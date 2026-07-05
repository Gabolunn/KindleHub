import fs from 'fs'
import path from 'path'
import axios from 'axios'
import { safeName } from '../download.js'
import { zipFiles } from '../archive.js'

// InManga: sitio de manga 100% en español.
const BASE = 'https://inmanga.com'
const CDN = 'https://cdn1.intomanga.com'
const THUMBS = 'https://pack-yak.intomanga.com'
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36'

const http = axios.create({
  baseURL: BASE,
  timeout: 30000,
  headers: { 'User-Agent': UA, Referer: BASE + '/' }
})

function stripTags(s) {
  return s.replace(/<[^>]*>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim()
}

export default {
  id: 'inmanga',
  name: 'InManga (español)',
  primary: false,
  hasLanguages: false,

  async search(query) {
    const body = new URLSearchParams()
    body.append('filter[generes][]', '-1')
    body.append('filter[queryString]', query)
    body.append('filter[skip]', '0')
    body.append('filter[take]', '24')
    body.append('filter[sortby]', '1')
    body.append('filter[broadcastStatus]', '0')
    body.append('filter[onlyFavorites]', 'false')
    body.append('d', '')

    const { data } = await http.post('/manga/getMangasConsultResult', body.toString(), {
      headers: { 'X-Requested-With': 'XMLHttpRequest', 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8' }
    })

    const html = String(data)
    const results = []
    const seen = new Set()
    const blockRe = /<a href="\/ver\/manga\/([^/"]+)\/([0-9a-f-]{36})"[^>]*>([\s\S]*?)<\/a>/gi
    let m
    while ((m = blockRe.exec(html)) !== null) {
      const [, slug, id, block] = m
      if (seen.has(id)) continue
      seen.add(id)
      const h4 = block.match(/<h4[^>]*>([\s\S]*?)<\/h4>/i)
      const title = (h4 ? stripTags(h4[1]) : decodeURIComponent(slug).replace(/-/g, ' ')) || slug
      results.push({
        id,
        slug,
        title,
        description: '',
        status: '',
        coverUrl: `${THUMBS}/thumbnails/manga/${slug}/${id}`,
        source: 'inmanga'
      })
    }
    return results
  },

  async chapters(mangaId) {
    const { data } = await http.get(`/chapter/getall?mangaIdentification=${mangaId}`, {
      headers: { 'X-Requested-With': 'XMLHttpRequest' }
    })
    let parsed
    try {
      parsed = typeof data === 'string' ? JSON.parse(data) : data
      if (parsed.data) parsed = JSON.parse(parsed.data)
    } catch {
      throw new Error('No se pudieron leer los capítulos de InManga.')
    }
    return (parsed.result || [])
      .map((c) => ({
        id: c.Identification,
        chapter: c.FriendlyChapterNumber || String(c.Number),
        title: '',
        language: 'es',
        pages: c.PagesCount || 0,
        group: 'InManga',
        source: 'inmanga'
      }))
      .sort((a, b) => parseFloat(a.chapter || 0) - parseFloat(b.chapter || 0))
  },

  // Resuelve las URLs de las páginas sin descargarlas (para el lector en streaming).
  async pages(payload) {
    const { chapterId } = payload
    const { data } = await http.get(`/chapter/chapterIndexControls?identification=${chapterId}`, {
      headers: { 'X-Requested-With': 'XMLHttpRequest' }
    })
    const h = String(data)
    const grabInput = (name) => {
      const tag = (h.match(new RegExp(`<input[^>]*\\bid="${name}"[^>]*>`, 'i')) || [])[0] || ''
      return (tag.match(/value="([0-9a-f-]{36})"/i) || [])[1] || ''
    }
    const mangaId = grabInput('MangaIdentification').toLowerCase()
    const cid = (grabInput('ChapterIdentification') || chapterId).toLowerCase()
    const pageIds = [...h.matchAll(/<img[^>]*ImageContainer[^>]*>/gi)]
      .map((m) => (m[0].match(/id="([0-9a-f-]{36})"/i) || [])[1])
      .filter(Boolean)

    if (!mangaId || pageIds.length === 0) {
      throw new Error('No se pudieron obtener las páginas del capítulo en InManga.')
    }
    return {
      urls: pageIds.map((pid) => `${CDN}/i/m/${mangaId}/c/${cid}/o/${pid.toLowerCase()}.jpg`),
      referer: BASE + '/'
    }
  },

  async download(payload, { outDir, onProgress } = {}) {
    const { chapterId, fileBaseName } = payload

    const { urls } = await this.pages(payload)
    const total = urls.length
    const tmpDir = path.join(outDir, `.tmp_${chapterId}`)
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
          const p = path.join(tmpDir, String(i + 1).padStart(4, '0') + '.jpg')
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

    const cbz = path.join(outDir, `${safeName(fileBaseName || chapterId)}.cbz`)
    await zipFiles(localFiles, cbz)
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true })
    } catch {
      /* noop */
    }
    return cbz
  }
}
