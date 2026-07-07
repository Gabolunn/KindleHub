import { Filesystem, Directory } from '@capacitor/filesystem'
import { Preferences } from '@capacitor/preferences'
import { getConnector } from './connectors.js'
import { fetchImageRaw } from './net.js'

// Descargas offline: las imágenes van a archivos (Directory.Data, interno de la
// app, sin permisos) y el índice a Preferences. El lector las sirve primero.

const DL_KEY = 'kh-downloads'
let idx = null // { [chapterId]: { dir, mangaKey, title, coverUrl, source, chapter, pages, cts, bytes, at } }

async function loadIdx() {
  if (idx) return idx
  try {
    const { value } = await Preferences.get({ key: DL_KEY })
    idx = value ? JSON.parse(value) : {}
  } catch { idx = {} }
  return idx
}
async function saveIdx() {
  try { await Preferences.set({ key: DL_KEY, value: JSON.stringify(idx) }) } catch { /* noop */ }
}

// Nombre de carpeta seguro (los ids de MangaMx son URLs completas).
function dirFor(chapterId) {
  let h = 5381
  for (let i = 0; i < chapterId.length; i++) h = ((h << 5) + h + chapterId.charCodeAt(i)) >>> 0
  return 'chapters/' + h.toString(16)
}

export async function isDownloaded(chapterId) {
  const d = await loadIdx()
  return !!d[chapterId]
}

export async function localPages(chapterId) {
  const d = await loadIdx()
  return d[chapterId]?.pages || null
}

export async function localPage(chapterId, i) {
  const d = await loadIdx()
  const entry = d[chapterId]
  if (!entry) throw new Error('Capítulo no descargado.')
  const { data } = await Filesystem.readFile({ path: `${entry.dir}/${i}.img`, directory: Directory.Data })
  return `data:${entry.cts?.[i] || 'image/jpeg'};base64,${data}`
}

/** Descarga un capítulo completo; onProgress(hechas, total). */
export async function downloadChapter(manga, ch, onProgress) {
  const d = await loadIdx()
  if (d[ch.id]) return d[ch.id]
  const conn = getConnector(ch.source)
  const { urls, referer } = await conn.pages({ chapterId: ch.id, source: ch.source })
  if (!urls.length) throw new Error('El capítulo no tiene páginas.')
  const dir = dirFor(ch.id)
  const cts = []
  let bytes = 0
  for (let i = 0; i < urls.length; i++) {
    let raw
    try { raw = await fetchImageRaw(urls[i], referer) } catch {
      await new Promise((r) => setTimeout(r, 800))
      raw = await fetchImageRaw(urls[i], referer) // segundo intento; si falla, aborta
    }
    await Filesystem.writeFile({ path: `${dir}/${i}.img`, data: raw.b64, directory: Directory.Data, recursive: true })
    cts.push(raw.ct)
    bytes += Math.floor(raw.b64.length * 0.75)
    onProgress?.(i + 1, urls.length)
  }
  d[ch.id] = {
    dir, mangaKey: (manga.title || '').toLowerCase().replace(/[^a-z0-9]/g, ''),
    title: manga.title, coverUrl: manga.coverUrl || '', source: ch.source,
    chapter: ch.chapter, pages: urls.length, cts, bytes, at: Date.now()
  }
  await saveIdx()
  return d[ch.id]
}

export async function removeChapter(chapterId) {
  const d = await loadIdx()
  const entry = d[chapterId]
  if (!entry) return
  try { await Filesystem.rmdir({ path: entry.dir, directory: Directory.Data, recursive: true }) } catch { /* ya no está */ }
  delete d[chapterId]
  await saveIdx()
}

/** Lista agrupada por manga, para la sección Descargas del Perfil. */
export async function listDownloads() {
  const d = await loadIdx()
  const byManga = new Map()
  for (const [chapterId, e] of Object.entries(d)) {
    if (!byManga.has(e.mangaKey)) byManga.set(e.mangaKey, { mangaKey: e.mangaKey, title: e.title, coverUrl: e.coverUrl, source: e.source, chapters: [], bytes: 0 })
    const g = byManga.get(e.mangaKey)
    g.chapters.push({ chapterId, chapter: e.chapter, pages: e.pages, bytes: e.bytes, at: e.at })
    g.bytes += e.bytes || 0
  }
  const groups = [...byManga.values()]
  for (const g of groups) g.chapters.sort((a, b) => parseFloat(a.chapter || 0) - parseFloat(b.chapter || 0))
  return groups.sort((a, b) => b.chapters.at(-1).at - a.chapters.at(-1).at)
}
