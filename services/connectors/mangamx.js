import fs from 'fs'
import path from 'path'
import axios from 'axios'
import { safeName } from '../download.js'
import { zipFiles } from '../archive.js'

// MangaMx (manga-oni.com): sitio de manga en español.
const BASE = 'https://manga-oni.com'
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36'

const http = axios.create({
  baseURL: BASE,
  timeout: 30000,
  headers: { 'User-Agent': UA, Referer: BASE + '/' }
})

const stripTags = (s) => s.replace(/<[^>]*>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim()

export default {
  id: 'mangamx',
  name: 'MangaMx (español)',
  primary: false,
  hasLanguages: false,

  async search(query) {
    const { data } = await http.get('/buscar', { params: { q: query } })
    const html = String(data)
    const results = []
    const seen = new Set()
    const re = /<a[^>]+href="(https?:\/\/manga-oni\.com\/manga\/[^"]+)"[^>]*>([\s\S]*?)<\/a>/gi
    let m
    while ((m = re.exec(html)) !== null) {
      const url = m[1]
      const inner = m[2]
      const slug = (url.match(/\/manga\/([^/]+)/) || [])[1] || ''
      const alt = (inner.match(/alt="([^"]+)"/i) || [])[1]
      const text = stripTags(inner)
      const title = (alt || text || decodeURIComponent(slug).replace(/-/g, ' ')).trim()
      if (!slug) continue
      if (seen.has(url)) {
        // si ya existe pero ahora tenemos mejor título, actualízalo
        const ex = results.find((r) => r.id === url)
        if (ex && (!ex.title || ex.title.length < 2) && title) ex.title = title
        continue
      }
      seen.add(url)
      const cover = (inner.match(/(?:data-src|src)="([^"]+)"/i) || [])[1] || ''
      results.push({ id: url, slug, title, status: '', coverUrl: cover, source: 'mangamx' })
    }
    return results
  },

  async chapters(mangaUrl) {
    const { data } = await http.get(mangaUrl)
    const html = String(data)
    const seen = new Set()
    const chapters = []
    const re = /<a[^>]+href="(https?:\/\/manga-oni\.com\/lector\/[^"]+)"[^>]*>([\s\S]*?)<\/a>/gi
    let m
    while ((m = re.exec(html)) !== null) {
      const url = m[1]
      if (seen.has(url)) continue
      seen.add(url)
      const inner = m[2]
      const num =
        (inner.match(/data-num="([\d.]+)"/i) || [])[1] ||
        (url.match(/\/lector\/[^/]+\/([\d.]+)/) || [])[1] ||
        '0'
      chapters.push({
        id: url,
        chapter: num,
        title: '',
        language: 'es',
        pages: 0,
        group: 'MangaMx',
        source: 'mangamx'
      })
    }
    return chapters.sort((a, b) => parseFloat(a.chapter || 0) - parseFloat(b.chapter || 0))
  },

  // Resuelve las URLs de las páginas sin descargarlas (para el lector en streaming).
  async pages(payload) {
    const chapterUrl = payload.chapterId
    const { data } = await http.get(chapterUrl)
    const html = String(data)
    const script = (html.match(/<script[^>]*>([^<]*unicap[^<]*)<\/script>/i) || [])[1] || ''
    const b64 = (script.match(/'([^']+)'/) || [])[1]
    if (!b64) throw new Error('No se pudieron leer las páginas del capítulo en MangaMx.')

    let decoded = ''
    for (let drop = 0; drop <= 6 && !decoded.includes('||'); drop++) {
      try {
        const d = Buffer.from(b64.slice(0, b64.length - drop), 'base64').toString('utf-8')
        if (d.includes('||') && d.includes('[')) decoded = d
      } catch {
        /* probar siguiente */
      }
    }
    if (!decoded) throw new Error('No se pudo decodificar la lista de páginas en MangaMx.')

    const imgPath = decoded.split('||')[0]
    const files = decoded
      .substring(decoded.indexOf('[') + 1, decoded.indexOf(']'))
      .split(',')
      .map((x) => x.replace(/"/g, '').trim())
      .filter(Boolean)
    if (files.length === 0) throw new Error('El capítulo no tiene páginas (MangaMx).')

    return { urls: files.map((f) => imgPath + f), referer: BASE + '/' }
  },

  async download(payload, { outDir, onProgress } = {}) {
    const { urls } = await this.pages(payload)
    const total = urls.length
    const tmpDir = path.join(outDir, `.tmp_mx_${Date.now()}`)
    fs.mkdirSync(tmpDir, { recursive: true })
    const localFiles = new Array(total)
    let done = 0
    let next = 0
    const CONCURRENCY = Math.min(6, total)

    async function fetchOne(i) {
      const url = urls[i]
      let lastErr
      for (let a = 0; a < 3; a++) {
        try {
          const resp = await axios.get(url, { responseType: 'arraybuffer', timeout: 60000, headers: { 'User-Agent': UA, Referer: BASE + '/' } })
          const p = path.join(tmpDir, String(i + 1).padStart(4, '0') + '.webp')
          fs.writeFileSync(p, Buffer.from(resp.data))
          localFiles[i] = p
          return
        } catch (e) {
          lastErr = e
        }
      }
      throw lastErr
    }
    async function worker() {
      while (true) {
        const i = next++
        if (i >= total) break
        await fetchOne(i)
        done++
        if (onProgress) onProgress({ received: done, total, percent: Math.round((done / total) * 100), phase: 'descargando' })
      }
    }
    await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()))

    const cbz = path.join(outDir, `${safeName(payload.fileBaseName || 'cap')}.cbz`)
    await zipFiles(localFiles, cbz)
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true })
    } catch {
      /* noop */
    }
    return cbz
  }
}
