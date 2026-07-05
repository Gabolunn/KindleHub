import fs from 'fs'
import path from 'path'
import axios from 'axios'
import { USER_AGENT, safeName } from './download.js'
import { zipFiles } from './archive.js'
import { dohHttpsAgent } from './doh.js'

const API = 'https://api.mangadex.org'
const COVERS = 'https://uploads.mangadex.org/covers'

// MangaDex usa parámetros de array con la forma `clave[]=a&clave[]=b`.
// Serializamos manualmente para respetar exactamente ese formato.
function serializeParams(params) {
  const sp = new URLSearchParams()
  for (const [key, val] of Object.entries(params)) {
    if (val === undefined || val === null) continue
    if (Array.isArray(val)) {
      for (const v of val) sp.append(key, v)
    } else {
      sp.append(key, val)
    }
  }
  return sp.toString()
}

const http = axios.create({
  baseURL: API,
  timeout: 30000,
  headers: { 'User-Agent': USER_AGENT },
  paramsSerializer: { serialize: serializeParams },
  httpsAgent: dohHttpsAgent
})

function pickTitle(attributes) {
  const t = attributes.title || {}
  return (
    t.es ||
    t['es-la'] ||
    t.en ||
    t.ja ||
    Object.values(t)[0] ||
    'Sin título'
  )
}

/** Busca manga por nombre. Devuelve lista normalizada. */
export async function searchManga(query) {
  if (!query || !query.trim()) return []
  const { data } = await http.get('/manga', {
    params: {
      title: query,
      limit: 48,
      'includes[]': 'cover_art',
      'order[relevance]': 'desc',
      'contentRating[]': ['safe', 'suggestive', 'erotica', 'pornographic']
    }
  })

  return (data.data || []).map((m) => {
    const cover = (m.relationships || []).find((r) => r.type === 'cover_art')
    const fileName = cover?.attributes?.fileName
    const description =
      m.attributes?.description?.es ||
      m.attributes?.description?.en ||
      Object.values(m.attributes?.description || {})[0] ||
      ''
    const tags = (m.attributes?.tags || [])
      .map((t) => t.attributes?.name?.es || t.attributes?.name?.en)
      .filter(Boolean)
      .slice(0, 3)
    return {
      id: m.id,
      title: pickTitle(m.attributes),
      description,
      status: m.attributes?.status || '',
      year: m.attributes?.year || null,
      tags,
      coverUrl: fileName ? `${COVERS}/${m.id}/${fileName}.256.jpg` : ''
    }
  })
}

/** Mangas populares (más seguidos) con capítulos disponibles en español. */
export async function popularManga(limit = 24) {
  const { data } = await http.get('/manga', {
    params: {
      limit,
      'includes[]': 'cover_art',
      'order[followedCount]': 'desc',
      hasAvailableChapters: 'true',
      'availableTranslatedLanguage[]': ['es-la', 'es'],
      'contentRating[]': ['safe', 'suggestive']
    }
  })
  return (data.data || []).map((m) => {
    const cover = (m.relationships || []).find((r) => r.type === 'cover_art')
    const fileName = cover?.attributes?.fileName
    return {
      id: m.id,
      title: pickTitle(m.attributes),
      description: m.attributes?.description?.es || m.attributes?.description?.en || '',
      status: m.attributes?.status || '',
      year: m.attributes?.year || null,
      tags: (m.attributes?.tags || []).map((t) => t.attributes?.name?.es || t.attributes?.name?.en).filter(Boolean).slice(0, 3),
      coverUrl: fileName ? `${COVERS}/${m.id}/${fileName}.256.jpg` : '',
      source: 'mangadex'
    }
  })
}

/**
 * Lista capítulos de un manga. Por defecto prioriza español LATAM.
 * Devuelve UN capítulo por número, eligiendo el mejor idioma disponible
 * según el orden de `languages` (es-la > es > en por defecto).
 */
export async function getChapters(mangaId, { languages = ['es-la', 'es', 'en'] } = {}) {
  const all = []
  let offset = 0
  const limit = 100

  // El feed pagina; recogemos hasta un máximo razonable.
  for (let i = 0; i < 20; i++) {
    const { data } = await http.get(`/manga/${mangaId}/feed`, {
      params: {
        limit,
        offset,
        'translatedLanguage[]': languages,
        'order[chapter]': 'asc',
        'includes[]': 'scanlation_group',
        'contentRating[]': ['safe', 'suggestive', 'erotica', 'pornographic']
      }
    })
    const batch = data.data || []
    all.push(...batch)
    offset += limit
    if (offset >= (data.total || 0) || batch.length === 0) break
  }

  // Rango de preferencia de idioma (menor = mejor).
  const langRank = (l) => {
    const i = languages.indexOf(l)
    return i === -1 ? 999 : i
  }

  // Agrupa por número de capítulo y se queda con el mejor idioma.
  const byNum = new Map()
  for (const c of all) {
    const a = c.attributes || {}
    if (!a.pages || a.pages === 0) continue
    const group = (c.relationships || []).find((r) => r.type === 'scanlation_group')
    const num = a.chapter || '0'
    const entry = {
      id: c.id,
      chapter: num,
      title: a.title || '',
      language: a.translatedLanguage || '',
      pages: a.pages || 0,
      group: group?.attributes?.name || '',
      publishedAt: a.publishAt || ''
    }
    const existing = byNum.get(num)
    if (!existing || langRank(entry.language) < langRank(existing.language)) {
      byNum.set(num, entry)
    }
  }

  return [...byNum.values()].sort((x, y) => parseFloat(x.chapter || 0) - parseFloat(y.chapter || 0))
}

/**
 * Devuelve las URLs de las páginas de un capítulo, sin descargarlas.
 * Sirve para el lector en streaming (leer sin bajar el CBZ).
 * @returns {Promise<{urls: string[], referer: string}>}
 */
export async function getPages(chapterId, { dataSaver = false } = {}) {
  const { data: server } = await http.get(`/at-home/server/${chapterId}`)
  const baseUrl = server.baseUrl
  const hash = server.chapter.hash
  const files = dataSaver ? server.chapter.dataSaver : server.chapter.data
  const mode = dataSaver ? 'data-saver' : 'data'
  return {
    urls: files.map((f) => `${baseUrl}/${mode}/${hash}/${f}`),
    referer: 'https://mangadex.org/'
  }
}

/**
 * Descarga un capítulo como CBZ.
 * Devuelve la ruta del .cbz generado.
 * onProgress({ received, total, percent, phase })
 */
export async function downloadChapter(chapterId, { outDir, fileBaseName, dataSaver = false, onProgress } = {}) {
  // 1. Reutilizamos la resolución de páginas del lector en streaming.
  const { urls } = await getPages(chapterId, { dataSaver })
  const total = urls.length

  const tmpDir = path.join(outDir, `.tmp_${chapterId}`)
  fs.mkdirSync(tmpDir, { recursive: true })

  // 2. Descargamos las páginas EN PARALELO (mucho más rápido), con reintentos.
  const localFiles = new Array(urls.length)
  const startTime = Date.now()
  let bytes = 0
  let done = 0
  let next = 0
  const CONCURRENCY = Math.min(6, urls.length)

  async function fetchOne(i) {
    const url = urls[i]
    const ext = path.extname(new URL(url).pathname) || '.jpg'
    const localPath = path.join(tmpDir, String(i + 1).padStart(4, '0') + ext)
    let lastErr
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const resp = await axios.get(url, {
          responseType: 'arraybuffer',
          timeout: 60000,
          headers: { 'User-Agent': USER_AGENT },
          httpsAgent: dohHttpsAgent
        })
        fs.writeFileSync(localPath, Buffer.from(resp.data))
        localFiles[i] = localPath
        bytes += resp.data.length
        return
      } catch (err) {
        lastErr = err
      }
    }
    throw lastErr
  }

  async function worker() {
    while (true) {
      const i = next++
      if (i >= urls.length) break
      await fetchOne(i)
      done++
      if (onProgress) {
        const elapsed = Math.max(0.001, (Date.now() - startTime) / 1000)
        onProgress({
          received: done,
          total,
          percent: Math.round((done / total) * 100),
          bytes,
          speed: bytes / elapsed, // bytes/segundo
          eta: done < total ? (elapsed / done) * (total - done) : 0, // segundos
          phase: 'descargando'
        })
      }
    }
  }

  await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()))

  // 3. Empaquetamos en CBZ (zip).
  const cbzPath = path.join(outDir, `${safeName(fileBaseName || chapterId)}.cbz`)
  await zipFiles(localFiles, cbzPath)

  // 4. Limpieza de temporales.
  try {
    fs.rmSync(tmpDir, { recursive: true, force: true })
  } catch {
    /* noop */
  }

  return cbzPath
}
