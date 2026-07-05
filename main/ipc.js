import { ipcMain, dialog, shell, app, BrowserWindow } from 'electron'
import path from 'path'
import fs from 'fs'
import { pathToFileURL } from 'url'
import { cbzToReaderHtml } from '../services/builtin.js'
import { getSettings, getSettingsInternal, setSettings } from '../services/settings.js'
import * as library from '../services/library.js'
import { getConnector, listConnectors } from '../services/connectors/index.js'
import { popularManga } from '../services/mangadex.js'
import * as tracking from '../services/tracking.js'
import { searchGutenberg } from '../services/gutenberg.js'
import { searchOpenLibrary, resolveOpenLibraryDownload } from '../services/openlibrary.js'
import { searchStandardEbooks } from '../services/standardebooks.js'
import { getToolsStatus, clearToolCache, isCalibreAvailable } from '../services/tools.js'
import { convertForKindle } from '../services/conversion.js'
import { convertFile } from '../services/converter.js'
import { fetchImageDataUrl } from '../services/media.js'
import { openPreview } from '../services/previewer.js'
import { detectKindleDrives, copyToKindle, isUsbNative } from '../services/usb.js'
import { sendToKindle, verifySmtp } from '../services/email.js'
import { startWatcher, stopWatcher, isWatching } from '../services/watcher.js'
import { downloadFile, safeName } from '../services/download.js'

const KINDLE_READY = ['.epub', '.pdf', '.azw3', '.mobi']

let getWin = () => null

function notify(channel, payload) {
  const win = getWin()
  if (win && !win.isDestroyed()) win.webContents.send(channel, payload)
}

/** Para libros: a qué formato convertir según extensión. null = ya es válido. */
function targetFormat(ext, settings) {
  ext = ext.toLowerCase()
  if (ext === '.txt') return settings.kindleFormat
  if (KINDLE_READY.includes(ext)) return null
  return settings.kindleFormat
}

/**
 * Conversión tolerante a fallos con selección automática de motor.
 * Si falla (p. ej. faltan herramientas), no rompe el flujo: deja el original.
 */
async function convertSafe({ inputPath, type, settings, outDir, sendProgress }) {
  const ext = path.extname(inputPath).toLowerCase()
  const dir = outDir || path.dirname(inputPath)
  const isComic = ['.cbz', '.cbr'].includes(ext)

  if (type === 'manga' || isComic) {
    try {
      if (sendProgress) sendProgress({ phase: 'convirtiendo', percent: null })
      const r = await convertForKindle(inputPath, {
        type: 'manga',
        format: settings.mangaFormat,
        outDir: dir,
        profile: settings.kindleProfile,
        engine: settings.convertEngine
      })
      return { kindlePath: r.outputPath, format: r.format, status: 'convertido', warning: '', engine: r.engine }
    } catch (err) {
      return { kindlePath: inputPath, format: ext.slice(1), status: 'descargado', warning: err.message }
    }
  }

  const target = targetFormat(ext, settings)
  if (!target) {
    return { kindlePath: inputPath, format: ext.slice(1), status: 'descargado', warning: '' }
  }
  try {
    if (sendProgress) sendProgress({ phase: 'convirtiendo', percent: null })
    const r = await convertForKindle(inputPath, { type: 'libro', format: target, outDir: dir })
    return { kindlePath: r.outputPath, format: r.format, status: 'convertido', warning: '' }
  } catch (err) {
    return { kindlePath: inputPath, format: ext.slice(1), status: 'descargado', warning: err.message }
  }
}

export function registerIpc(getWindow) {
  getWin = getWindow

  // ---------- Ajustes ----------
  ipcMain.handle('settings:get', () => getSettings())
  ipcMain.handle('settings:set', (_e, patch) => {
    const res = setSettings(patch)
    clearToolCache() // por si cambiaron rutas de Calibre/KCC/Previewer
    return res
  })

  // ---------- Ventana (barra de título propia) ----------
  ipcMain.handle('win:minimize', () => getWin()?.minimize())
  ipcMain.handle('win:maximize', () => {
    const w = getWin()
    if (!w) return false
    w.isMaximized() ? w.unmaximize() : w.maximize()
    return w.isMaximized()
  })
  ipcMain.handle('win:close', () => getWin()?.close())

  // ---------- Sistema / diálogos / herramientas ----------
  ipcMain.handle('dialog:pickFolder', async () => {
    const res = await dialog.showOpenDialog(getWin(), { properties: ['openDirectory'] })
    return res.canceled ? null : res.filePaths[0]
  })
  ipcMain.handle('dialog:pickExe', async () => {
    const res = await dialog.showOpenDialog(getWin(), {
      properties: ['openFile'],
      filters: process.platform === 'win32' ? [{ name: 'Ejecutables', extensions: ['exe'] }] : []
    })
    return res.canceled ? null : res.filePaths[0]
  })
  ipcMain.handle('dialog:openPath', async (_e, p) => {
    if (p) await shell.openPath(p)
    return true
  })
  ipcMain.handle('system:tools', () => getToolsStatus())
  // Proxy de imágenes (portadas) vía DoH para saltarse el bloqueo DNS del navegador.
  ipcMain.handle('image:get', (_e, url) => fetchImageDataUrl(url))

  // ---------- Manga (conectores: MangaDex principal + InManga) ----------
  ipcMain.handle('manga:sources', () =>
    listConnectors().map((c) => ({ id: c.id, name: c.name, primary: !!c.primary, hasLanguages: !!c.hasLanguages }))
  )
  ipcMain.handle('manga:search', (_e, query, source) => getConnector(source).search(query))

  // Búsqueda combinada en todas las fuentes (sin exponerlas). Deduplica por
  // título; ante empate conserva la primera fuente registrada (mejor metadata).
  ipcMain.handle('manga:searchAll', async (_e, query) => {
    const conns = listConnectors()
    const lists = await Promise.all(conns.map((c) => c.search(query).catch(() => [])))
    const norm = (t) => (t || '').toLowerCase().replace(/[^a-z0-9]/g, '')
    const byTitle = new Map()
    lists.forEach((list) => {
      for (const r of list) {
        const k = norm(r.title)
        if (!k) continue
        const ex = byTitle.get(k)
        if (!ex) byTitle.set(k, r)
        else if (!ex.coverUrl && r.coverUrl) byTitle.set(k, r) // prefiere el que tenga portada
      }
    })
    return [...byTitle.values()]
  })
  ipcMain.handle('manga:chapters', (_e, mangaId, opts = {}) =>
    getConnector(opts.source).chapters(mangaId, { languages: opts.languages })
  )

  // ---------- Lector en streaming (leer sin descargar) ----------
  // El main cachea las URLs de cada capítulo; el renderer sólo pide páginas por
  // índice, así nunca maneja URLs ni sabe de qué sitio vienen.
  const pageCache = new Map() // chapterId -> { urls, referer }
  ipcMain.handle('manga:pages', async (_e, payload) => {
    const conn = getConnector(payload.source)
    if (!conn.pages) throw new Error('Esta fuente no permite lectura directa.')
    const { urls, referer } = await conn.pages(payload)
    pageCache.set(payload.chapterId, { urls, referer })
    if (pageCache.size > 30) pageCache.delete(pageCache.keys().next().value)
    return { count: urls.length }
  })
  ipcMain.handle('manga:page', async (_e, chapterId, index) => {
    const entry = pageCache.get(chapterId)
    if (!entry) throw new Error('El capítulo aún no está abierto.')
    return fetchImageDataUrl(entry.urls[index], entry.referer)
  })
  ipcMain.handle('manga:popular', () => popularManga(24).catch(() => []))

  // ---------- Seguimiento (seguidas / progreso / leídos) ----------
  ipcMain.handle('track:follows', () => tracking.listFollows())
  ipcMain.handle('track:isFollowed', (_e, title) => tracking.isFollowed(title))
  ipcMain.handle('track:follow', (_e, manga, lastSeenMax) => tracking.follow(manga, lastSeenMax))
  ipcMain.handle('track:unfollow', (_e, title) => tracking.unfollow(title))
  ipcMain.handle('track:progress', () => tracking.listProgress())
  ipcMain.handle('track:saveProgress', (_e, p) => tracking.saveProgress(p))
  ipcMain.handle('track:removeProgress', (_e, title) => tracking.removeProgress(title))
  ipcMain.handle('track:markRead', (_e, title, chapterNum) => tracking.markRead(title, chapterNum))
  ipcMain.handle('track:readSet', (_e, title) => tracking.readSet(title))

  // Revisa las series seguidas y cuenta capítulos nuevos (número > marca de agua).
  ipcMain.handle('track:checkNew', async () => {
    const norm = (t) => (t || '').toLowerCase().replace(/[^a-z0-9]/g, '')
    const follows = tracking.listFollows()
    let totalNew = 0
    for (const f of follows) {
      try {
        let chs = []
        try { chs = await getConnector(f.source).chapters(f.mangaId, { languages: ['es-la', 'es', 'en'] }) } catch { chs = [] }
        if (!chs.length) {
          // fuente caída o id viejo: rebusca por título en todas las fuentes
          for (const c of listConnectors()) {
            try {
              const res = await c.search(f.title)
              const m = res.find((r) => norm(r.title) === norm(f.title))
              if (!m) continue
              const c2 = await c.chapters(m.id, { languages: ['es-la', 'es', 'en'] })
              if (c2.length) { chs = c2; tracking.updateFollow(f.key, { mangaId: m.id, source: c.id }); break }
            } catch { /* siguiente */ }
          }
        }
        const maxNum = chs.reduce((mx, c) => Math.max(mx, parseFloat(c.chapter) || 0), 0)
        const newCount = chs.filter((c) => (parseFloat(c.chapter) || 0) > (f.lastSeenMax || 0)).length
        tracking.updateFollow(f.key, { newCount, latestMax: maxNum })
        totalNew += newCount
      } catch { /* siguiente serie */ }
    }
    tracking.setLastCheck(Date.now())
    return { follows: tracking.listFollows(), totalNew }
  })

  ipcMain.handle('manga:download', async (event, payload) => {
    const settings = getSettingsInternal()
    const { chapterId, mangaTitle, chapterNumber, chapterLang, coverUrl } = payload
    const outDir = path.join(settings.downloadDir, 'Manga', safeName(mangaTitle))
    const baseName = `${mangaTitle} - Cap ${chapterNumber}${chapterLang ? ` [${chapterLang}]` : ''}`
    const title = `${mangaTitle} — Cap. ${chapterNumber}`

    const sendProgress = (extra) =>
      event.sender.send('progress', { id: chapterId, scope: 'manga', label: title, ...extra })

    sendProgress({ phase: 'descargando', percent: 0 })
    const conn = getConnector(payload.source)
    const cbz = await conn.download(
      { chapterId, fileBaseName: baseName, dataSaver: payload.dataSaver, pages: payload.pages },
      {
        outDir,
        onProgress: (p) =>
          sendProgress({ phase: 'descargando', percent: p.percent, speed: p.speed, eta: p.eta })
      }
    )

    const conv = await convertSafe({ inputPath: cbz, type: 'manga', settings, outDir, sendProgress })
    const item = library.addItem({
      type: 'manga',
      title,
      author: '',
      source: 'KindleHub',
      format: conv.format,
      filePath: cbz,
      kindlePath: conv.kindlePath,
      coverUrl: coverUrl || '',
      status: conv.status,
      error: conv.warning || ''
    })

    sendProgress({ phase: 'listo', percent: 100, done: true })
    notify('library:changed')
    return { item, warning: conv.warning, engine: conv.engine }
  })

  // ---------- Libros (Gutenberg / Open Library / Standard Ebooks) ----------
  ipcMain.handle('books:searchGutenberg', (_e, query) => searchGutenberg(query))
  ipcMain.handle('books:searchOpenLibrary', (_e, query) => searchOpenLibrary(query))
  ipcMain.handle('books:searchStandardEbooks', (_e, query) => searchStandardEbooks(query))

  ipcMain.handle('books:download', async (event, payload) => {
    const settings = getSettingsInternal()
    let { title, author, source, coverUrl, url, ia, format } = payload

    if (!url && ia) {
      const resolved = await resolveOpenLibraryDownload(ia, format || 'epub')
      url = resolved.url
      format = resolved.format
    }
    if (!url) throw new Error('Este resultado no tiene una descarga directa disponible.')

    format = (format || 'epub').toLowerCase()
    const outDir = path.join(settings.downloadDir, 'Libros')
    const dest = path.join(outDir, `${safeName(title)}.${format}`)
    const progressId = payload.id || url

    const sendProgress = (extra) =>
      event.sender.send('progress', { id: progressId, scope: 'libro', label: title, ...extra })

    sendProgress({ phase: 'descargando', percent: 0 })
    await downloadFile(url, dest, {
      onProgress: (p) => sendProgress({ phase: 'descargando', percent: p.percent })
    })

    const conv = await convertSafe({ inputPath: dest, type: 'libro', settings, outDir, sendProgress })
    const item = library.addItem({
      type: 'libro',
      title,
      author: author || '',
      source: source || '',
      format: conv.format || format,
      filePath: dest,
      kindlePath: conv.kindlePath || dest,
      coverUrl: coverUrl || '',
      status: conv.status,
      error: conv.warning || ''
    })

    sendProgress({ phase: 'listo', percent: 100, done: true })
    notify('library:changed')
    return { item, warning: conv.warning }
  })

  // ---------- Biblioteca ----------
  ipcMain.handle('library:list', () => library.listItems())
  ipcMain.handle('library:remove', (_e, id, opts) => {
    const ok = library.removeItem(id, opts || {})
    notify('library:changed')
    return ok
  })
  ipcMain.handle('library:openFolder', (_e, id) => {
    const item = library.getItem(id)
    const p = item?.kindlePath || item?.filePath
    if (p && fs.existsSync(p)) shell.showItemInFolder(p)
    return true
  })
  ipcMain.handle('library:openFile', async (_e, id) => {
    const item = library.getItem(id)
    const p = item?.kindlePath || item?.filePath
    if (p && fs.existsSync(p)) await shell.openPath(p)
    return true
  })
  ipcMain.handle('library:convert', async (_e, id, format) => {
    const settings = getSettingsInternal()
    const item = library.getItem(id)
    if (!item) throw new Error('No se encontró el elemento.')
    const src = item.filePath && fs.existsSync(item.filePath) ? item.filePath : item.kindlePath
    const r = await convertForKindle(src, {
      type: item.type,
      format,
      outDir: path.dirname(src),
      profile: settings.kindleProfile,
      engine: settings.convertEngine
    })
    const updated = library.updateItem(id, { kindlePath: r.outputPath, format: r.format, status: 'convertido', error: '' })
    notify('library:changed')
    return updated
  })
  ipcMain.handle('library:send', async (_e, id) => {
    const settings = getSettingsInternal()
    const item = library.getItem(id)
    if (!item) throw new Error('No se encontró el elemento.')
    const file = item.kindlePath && fs.existsSync(item.kindlePath) ? item.kindlePath : item.filePath
    if (!file || !fs.existsSync(file)) throw new Error('El archivo ya no existe en disco.')
    await sendToKindle({ filePath: file, kindleEmail: settings.kindleEmail, smtp: settings.smtp })
    const updated = library.updateItem(id, { status: 'enviado', sentAt: Date.now() })
    notify('library:changed')
    return updated
  })

  // ---------- USB (Kindle conectado por cable) ----------
  ipcMain.handle('usb:list', () => detectKindleDrives())
  ipcMain.handle('usb:copy', async (_e, id, driveRoot) => {
    const settings = getSettingsInternal()
    const item = library.getItem(id)
    if (!item) throw new Error('No se encontró el elemento.')

    const drives = detectKindleDrives()
    const drive = driveRoot ? drives.find((d) => d.root === driveRoot) : drives[0]
    if (!drive) throw new Error('No se detectó ningún Kindle conectado por USB.')

    let file = item.kindlePath && fs.existsSync(item.kindlePath) ? item.kindlePath : item.filePath
    if (!file || !fs.existsSync(file)) throw new Error('El archivo ya no existe en disco.')

    // Por USB el Kindle no lee EPUB: convertimos a formato nativo si hace falta.
    if (!isUsbNative(file)) {
      const target = item.type === 'manga' ? (settings.mangaFormat === 'kfx' ? 'azw3' : settings.mangaFormat) : 'azw3'
      const r = await convertForKindle(file, {
        type: item.type,
        format: target,
        outDir: path.dirname(file),
        profile: settings.kindleProfile,
        engine: settings.convertEngine
      })
      file = r.outputPath
      library.updateItem(id, { kindlePath: file, format: r.format })
    }

    const dest = copyToKindle(file, drive, { subfolder: settings.usbSubfolder })
    library.updateItem(id, { status: 'enviado', sentAt: Date.now() })
    notify('library:changed')
    return { dest, drive: drive.label }
  })

  // ---------- Lector integrado (ver sin Kindle) ----------
  ipcMain.handle('reader:open', async (_e, id) => {
    const item = library.getItem(id)
    if (!item) throw new Error('No se encontró el elemento.')
    const kp = item.kindlePath
    const fp = item.filePath
    const tmp = path.join(app.getPath('temp'), 'kindlehub-reader')

    // 1) Manga/cómic con CBZ: lector HTML propio (imágenes en scroll).
    if (fp && /\.cbz$/i.test(fp) && fs.existsSync(fp)) {
      const htmlPath = cbzToReaderHtml(fp, tmp, item.title)
      openReaderWindow(htmlPath, item.title)
      return { opened: 'reader' }
    }
    // 2) PDF (manga o libro): visor PDF integrado, en ventana propia.
    if (kp && /\.pdf$/i.test(kp) && fs.existsSync(kp)) {
      openReaderWindow(kp, item.title, true)
      return { opened: 'reader' }
    }
    // 3) Libro EPUB: lo convertimos a PDF (Calibre) y lo abrimos integrado.
    const src = kp && fs.existsSync(kp) ? kp : fp
    if (src && /\.epub$/i.test(src)) {
      if (await isCalibreAvailable()) {
        const pdf = await convertFile(src, 'pdf', { outDir: tmp })
        openReaderWindow(pdf, item.title, true)
        return { opened: 'reader' }
      }
      await shell.openPath(src)
      return { opened: 'external' }
    }
    // 4) Otros formatos: app del sistema.
    if (src && fs.existsSync(src)) {
      await shell.openPath(src)
      return { opened: 'external' }
    }
    throw new Error('No hay una vista previa disponible para este elemento.')
  })

  // ---------- Kindle Previewer ----------
  ipcMain.handle('preview:item', async (_e, id) => {
    const item = library.getItem(id)
    if (!item) throw new Error('No se encontró el elemento.')
    let file = item.kindlePath && fs.existsSync(item.kindlePath) ? item.kindlePath : item.filePath
    if (!file || !fs.existsSync(file)) throw new Error('El archivo ya no existe en disco.')

    // Kindle Previewer rechaza MOBI de Calibre/KindleGen: previsualizamos en EPUB.
    if (path.extname(file).toLowerCase() !== '.epub') {
      if (!(await isCalibreAvailable())) {
        throw new Error('Para previsualizar necesito generar un EPUB, y eso requiere Calibre instalado.')
      }
      const src = item.filePath && fs.existsSync(item.filePath) ? item.filePath : file
      const tmp = path.join(app.getPath('temp'), 'kindlehub-preview')
      file = await convertFile(src, 'epub', { outDir: tmp })
    }
    await openPreview(file)
    return true
  })

  // ---------- Email ----------
  ipcMain.handle('email:test', async (_e, smtp) => {
    const internal = getSettingsInternal().smtp
    const merged = { ...internal, ...smtp, password: smtp?.password || internal.password }
    await verifySmtp(merged)
    return true
  })

  // ---------- Watch folder ----------
  ipcMain.handle('watch:start', () => {
    const settings = getSettings()
    if (!settings.watchDir) throw new Error('Primero configura una carpeta de importación en Ajustes.')
    startWatcher(settings.watchDir, {
      onFile: (filePath) => handleWatchedFile(filePath),
      onError: (filePath, err) =>
        notify('watch:event', {
          type: 'error',
          message: `Error con ${filePath ? path.basename(filePath) : 'la carpeta'}: ${err.message}`
        })
    })
    return { watching: true, folder: settings.watchDir }
  })
  ipcMain.handle('watch:stop', () => {
    stopWatcher()
    return { watching: false }
  })
  ipcMain.handle('watch:status', () => {
    const settings = getSettings()
    return { watching: isWatching(), folder: settings.watchDir }
  })
}

// Ventana de lectura. Para PDF usa una sesión aparte (sin la CSP estricta)
// y el plugin PDF de Chromium; para HTML (manga) usa la sesión normal.
function openReaderWindow(filePath, title, isPdf = false) {
  const win = new BrowserWindow({
    width: isPdf ? 880 : 940,
    height: 1000,
    backgroundColor: '#14110c',
    title: title || 'Vista previa',
    autoHideMenuBar: true,
    // Sesión propia sin la CSP estricta: el visor PDF de Chromium (plugins)
    // y el lector de manga (script inline) necesitan salirse de la CSP global.
    webPreferences: { plugins: isPdf, partition: 'persist:kreader' }
  })
  win.loadURL(pathToFileURL(filePath).href)
}

/**
 * Procesa un archivo detectado en la carpeta watch:
 * lo convierte (si hace falta) al formato Kindle y lo registra en la biblioteca.
 * Convierte hacia downloadDir/Importados para no re-disparar el watcher.
 */
export async function handleWatchedFile(filePath) {
  const settings = getSettingsInternal()
  const ext = path.extname(filePath).toLowerCase()
  const baseName = path.basename(filePath, ext)
  const type = ['.cbz', '.cbr'].includes(ext) ? 'manga' : 'libro'
  const importDir = path.join(settings.downloadDir, 'Importados')
  fs.mkdirSync(importDir, { recursive: true })

  notify('watch:event', { type: 'info', message: `Detectado: ${path.basename(filePath)}. Procesando…` })

  let conv
  if (settings.autoConvertWatch) {
    conv = await convertSafe({ inputPath: filePath, type, settings, outDir: importDir })
  } else {
    conv = { kindlePath: filePath, format: ext.slice(1), status: 'descargado', warning: '' }
  }

  // Si no se convirtió pero ya es válido, lo copiamos a Importados (centralizado).
  let kindlePath = conv.kindlePath
  if (kindlePath === filePath && KINDLE_READY.includes(ext)) {
    const copyDest = path.join(importDir, path.basename(filePath))
    try {
      fs.copyFileSync(filePath, copyDest)
      kindlePath = copyDest
    } catch {
      kindlePath = filePath
    }
  }

  if (conv.warning) {
    notify('watch:event', { type: 'error', message: `No se pudo convertir ${baseName}: ${conv.warning}` })
  }

  const item = library.addItem({
    type,
    title: baseName,
    source: 'Importación manual',
    format: conv.format,
    filePath,
    kindlePath,
    status: conv.status,
    error: conv.warning
  })
  notify('library:changed')

  // Envío automático por email si está activado.
  if (settings.autoSendWatch && settings.kindleEmail && settings.smtp?.host) {
    try {
      await sendToKindle({ filePath: kindlePath, kindleEmail: settings.kindleEmail, smtp: settings.smtp })
      library.updateItem(item.id, { status: 'enviado', sentAt: Date.now() })
      notify('library:changed')
      notify('watch:event', { type: 'success', message: `${baseName} enviado a tu Kindle.` })
    } catch (err) {
      notify('watch:event', { type: 'error', message: `No se pudo enviar ${baseName}: ${err.message}` })
    }
  } else {
    notify('watch:event', { type: 'success', message: `${baseName} listo en la biblioteca.` })
  }

  return item
}
