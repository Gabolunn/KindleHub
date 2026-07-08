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
import { getToolsStatus, clearToolCache, isCalibreAvailable } from '../services/tools.js'
import { convertForKindle } from '../services/conversion.js'
import { convertFile } from '../services/converter.js'
import { fetchImageDataUrl } from '../services/media.js'
import { safeName } from '../services/download.js'

let getWin = () => null

function notify(channel, payload) {
  const win = getWin()
  if (win && !win.isDestroyed()) win.webContents.send(channel, payload)
}

async function convertSafe({ inputPath, settings, outDir, sendProgress }) {
  try {
    if (sendProgress) sendProgress({ phase: 'convirtiendo', percent: null })
    const r = await convertForKindle(inputPath, {
      type: 'manga',
      format: settings.mangaFormat,
      outDir,
      engine: settings.convertEngine
    })
    return { kindlePath: r.outputPath, format: r.format, status: 'convertido', warning: '', engine: r.engine }
  } catch (err) {
    return { kindlePath: inputPath, format: path.extname(inputPath).slice(1), status: 'descargado', warning: err.message }
  }
}

export function registerIpc(getWindow) {
  getWin = getWindow

  ipcMain.handle('settings:get', () => getSettings())
  ipcMain.handle('settings:set', (_e, patch) => {
    const res = setSettings(patch)
    clearToolCache()
    return res
  })

  ipcMain.handle('win:minimize', () => getWin()?.minimize())
  ipcMain.handle('win:maximize', () => {
    const w = getWin()
    if (!w) return false
    w.isMaximized() ? w.unmaximize() : w.maximize()
    return w.isMaximized()
  })
  ipcMain.handle('win:close', () => getWin()?.close())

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
  ipcMain.handle('image:get', (_e, url) => fetchImageDataUrl(url))

  ipcMain.handle('manga:sources', () =>
    listConnectors().map((c) => ({ id: c.id, name: c.name, primary: !!c.primary, hasLanguages: !!c.hasLanguages }))
  )
  ipcMain.handle('manga:search', (_e, query, source) => getConnector(source).search(query))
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
        else if (!ex.coverUrl && r.coverUrl) byTitle.set(k, r)
      }
    })
    return [...byTitle.values()]
  })
  ipcMain.handle('manga:chapters', (_e, mangaId, opts = {}) =>
    getConnector(opts.source).chapters(mangaId, { languages: opts.languages })
  )

  const pageCache = new Map()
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

  ipcMain.handle('track:follows', () => tracking.listFollows())
  ipcMain.handle('track:isFollowed', (_e, title) => tracking.isFollowed(title))
  ipcMain.handle('track:follow', (_e, manga, lastSeenMax) => tracking.follow(manga, lastSeenMax))
  ipcMain.handle('track:unfollow', (_e, title) => tracking.unfollow(title))
  ipcMain.handle('track:progress', () => tracking.listProgress())
  ipcMain.handle('track:saveProgress', (_e, p) => tracking.saveProgress(p))
  ipcMain.handle('track:removeProgress', (_e, title) => tracking.removeProgress(title))
  ipcMain.handle('track:markRead', (_e, title, chapterNum) => tracking.markRead(title, chapterNum))
  ipcMain.handle('track:readSet', (_e, title) => tracking.readSet(title))
  ipcMain.handle('track:checkNew', async () => {
    const norm = (t) => (t || '').toLowerCase().replace(/[^a-z0-9]/g, '')
    const follows = tracking.listFollows()
    let totalNew = 0
    for (const f of follows) {
      try {
        let chs = []
        try { chs = await getConnector(f.source).chapters(f.mangaId, { languages: ['es-la', 'es', 'en'] }) } catch { chs = [] }
        if (!chs.length) {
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

    const conv = await convertSafe({ inputPath: cbz, settings, outDir, sendProgress })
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

  ipcMain.handle('reader:open', async (_e, id) => {
    const item = library.getItem(id)
    if (!item) throw new Error('No se encontró el elemento.')
    const kp = item.kindlePath
    const fp = item.filePath
    const tmp = path.join(app.getPath('temp'), 'kindlehub-reader')

    if (fp && /\.cbz$/i.test(fp) && fs.existsSync(fp)) {
      const htmlPath = cbzToReaderHtml(fp, tmp, item.title)
      openReaderWindow(htmlPath, item.title)
      return { opened: 'reader' }
    }
    if (kp && /\.pdf$/i.test(kp) && fs.existsSync(kp)) {
      openReaderWindow(kp, item.title, true)
      return { opened: 'reader' }
    }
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
    if (src && fs.existsSync(src)) {
      await shell.openPath(src)
      return { opened: 'external' }
    }
    throw new Error('No hay una vista previa disponible para este elemento.')
  })
}

function openReaderWindow(filePath, title, isPdf = false) {
  const win = new BrowserWindow({
    width: isPdf ? 880 : 940,
    height: 1000,
    backgroundColor: '#14110c',
    title: title || 'Vista previa',
    autoHideMenuBar: true,
    webPreferences: { plugins: isPdf, partition: 'persist:kreader' }
  })
  win.loadURL(pathToFileURL(filePath).href)
}
