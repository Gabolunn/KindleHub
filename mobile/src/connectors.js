import { getText, getJson, postForm, qs } from './net.js'

// Conectores de manga para móvil. Misma lógica de parsing que el escritorio,
// pero sobre la capa de red nativa (CapacitorHttp). Sólo streaming (search /
// chapters / pages), sin descarga a disco.

const norm = (t) => (t || '').toLowerCase().replace(/[^a-z0-9]/g, '')

// Contenido +18 (MangaDex): solo se habilita con sesión iniciada (api.js).
let adultEnabled = false
export function setAdultContent(on) { adultEnabled = !!on }
const ratings = () => adultEnabled ? ['safe', 'suggestive', 'erotica', 'pornographic'] : ['safe', 'suggestive']

// ---------------- MangaDex ----------------
const MDX = 'https://api.mangadex.org'
const COVERS = 'https://uploads.mangadex.org/covers'

function mdxTitle(a) {
  const t = a.title || {}
  return t.es || t['es-la'] || t.en || t.ja || Object.values(t)[0] || 'Sin título'
}
function mdxMap(m) {
  const cover = (m.relationships || []).find((r) => r.type === 'cover_art')
  const fileName = cover?.attributes?.fileName
  return {
    id: m.id,
    title: mdxTitle(m.attributes),
    // Títulos alternativos (p. ej. "Solo Leveling" para "Na Honjaman Level Up"):
    // el fallback multi-fuente los usa para encontrar el manga en otros sitios.
    altTitles: (m.attributes?.altTitles || []).map((t) => t.es || t['es-la'] || t.en || Object.values(t)[0]).filter(Boolean).slice(0, 5),
    description: m.attributes?.description?.es || m.attributes?.description?.['es-la'] || m.attributes?.description?.en || Object.values(m.attributes?.description || {})[0] || '',
    status: m.attributes?.status || '',
    year: m.attributes?.year || null,
    tags: (m.attributes?.tags || []).map((t) => t.attributes?.name?.es || t.attributes?.name?.en).filter(Boolean).slice(0, 3),
    coverUrl: fileName ? `${COVERS}/${m.id}/${fileName}.256.jpg` : '',
    source: 'mangadex'
  }
}

const mangadex = {
  id: 'mangadex',
  async search(query) {
    const url = MDX + '/manga' + qs({
      title: query, limit: 48, 'includes[]': 'cover_art', 'order[relevance]': 'desc',
      'contentRating[]': ratings()
    })
    const data = await getJson(url)
    return (data.data || []).map(mdxMap)
  },
  async popular(limit = 24) {
    const url = MDX + '/manga' + qs({
      limit, 'includes[]': 'cover_art', 'order[followedCount]': 'desc',
      hasAvailableChapters: 'true', 'availableTranslatedLanguage[]': ['es-la', 'es'],
      'contentRating[]': ['safe', 'suggestive']
    })
    const data = await getJson(url)
    return (data.data || []).map(mdxMap)
  },
  async chapters(mangaId, { languages = ['es-la', 'es', 'en'] } = {}) {
    const all = []
    let offset = 0
    for (let i = 0; i < 20; i++) {
      const url = MDX + `/manga/${mangaId}/feed` + qs({
        limit: 100, offset, 'translatedLanguage[]': languages, 'order[chapter]': 'asc',
        'includes[]': 'scanlation_group', 'contentRating[]': ratings()
      })
      const data = await getJson(url)
      const batch = data.data || []
      all.push(...batch)
      offset += 100
      if (offset >= (data.total || 0) || batch.length === 0) break
    }
    const rank = (l) => { const i = languages.indexOf(l); return i === -1 ? 999 : i }
    // Dedupe de scanlators: mismo número + mismo idioma → gana el grupo que más
    // capítulos aporta a la serie (consistencia de traducción de principio a fin).
    const entries = []
    const groupCount = new Map()
    for (const c of all) {
      const a = c.attributes || {}
      if (!a.pages) continue
      const grp = (c.relationships || []).find((r) => r.type === 'scanlation_group')?.attributes?.name || ''
      entries.push({ id: c.id, chapter: a.chapter || '0', title: a.title || '', language: a.translatedLanguage || '', pages: a.pages || 0, group: grp, source: 'mangadex' })
      groupCount.set(grp, (groupCount.get(grp) || 0) + 1)
    }
    const byNum = new Map()
    for (const entry of entries) {
      const ex = byNum.get(entry.chapter)
      const better = !ex
        || rank(entry.language) < rank(ex.language)
        || (rank(entry.language) === rank(ex.language) && (groupCount.get(entry.group) || 0) > (groupCount.get(ex.group) || 0))
      if (better) byNum.set(entry.chapter, entry)
    }
    return [...byNum.values()].sort((x, y) => parseFloat(x.chapter || 0) - parseFloat(y.chapter || 0))
  },
  async pages({ chapterId, dataSaver = false }) {
    const server = await getJson(MDX + `/at-home/server/${chapterId}`)
    const files = dataSaver ? server.chapter.dataSaver : server.chapter.data
    const mode = dataSaver ? 'data-saver' : 'data'
    return { urls: files.map((f) => `${server.baseUrl}/${mode}/${server.chapter.hash}/${f}`), referer: 'https://mangadex.org/' }
  },
  async stats(mangaId) {
    const data = await getJson(MDX + `/statistics/manga/${mangaId}`)
    const s = data.statistics?.[mangaId] || {}
    return { rating: s.rating?.bayesian || s.rating?.average || 0, follows: s.follows || 0 }
  },
  async tags() {
    const ES = {
      'Action': 'Acción', 'Adventure': 'Aventura', 'Comedy': 'Comedia', 'Drama': 'Drama',
      'Fantasy': 'Fantasía', 'Horror': 'Horror', 'Mystery': 'Misterio', 'Romance': 'Romance',
      'Sci-Fi': 'Ciencia ficción', 'Slice of Life': 'Vida cotidiana', 'Sports': 'Deportes',
      'Psychological': 'Psicológico', 'Thriller': 'Thriller', 'Historical': 'Histórico',
      'Isekai': 'Isekai', 'Mecha': 'Mecha', 'Medical': 'Médico', 'Music': 'Música',
      'Philosophical': 'Filosófico', 'Tragedy': 'Tragedia', 'Wuxia': 'Wuxia',
      'Boys’ Love': 'Boys Love', 'Girls’ Love': 'Girls Love', 'Crime': 'Crimen',
      'Magical Girls': 'Chicas mágicas', 'Superhero': 'Superhéroes'
    }
    const data = await getJson(MDX + '/manga/tag')
    return (data.data || [])
      .filter((t) => t.attributes?.group === 'genre')
      .map((t) => ({ id: t.id, name: ES[t.attributes?.name?.en] || t.attributes?.name?.en || '?' }))
      .sort((a, b) => a.name.localeCompare(b.name, 'es'))
  },
  async byTag(tagId, limit = 48) {
    const url = MDX + '/manga' + qs({
      limit, 'includes[]': 'cover_art', 'includedTags[]': tagId, 'order[followedCount]': 'desc',
      hasAvailableChapters: 'true', 'availableTranslatedLanguage[]': ['es-la', 'es', 'en'],
      'contentRating[]': ratings()
    })
    const data = await getJson(url)
    return (data.data || []).map(mdxMap)
  },
  async topRated(limit = 24) {
    const url = MDX + '/manga' + qs({
      limit, 'includes[]': 'cover_art', 'order[rating]': 'desc',
      hasAvailableChapters: 'true', 'availableTranslatedLanguage[]': ['es-la', 'es'],
      'contentRating[]': ['safe', 'suggestive']
    })
    const data = await getJson(url)
    return (data.data || []).map(mdxMap)
  }
}

// ---------------- InManga ----------------
const IM = 'https://inmanga.com'
const IM_CDN = 'https://cdn1.intomanga.com'
const IM_THUMBS = 'https://pack-yak.intomanga.com'
const stripTags = (s) => s.replace(/<[^>]*>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim()

const inmanga = {
  id: 'inmanga',
  async search(query) {
    const html = await postForm(IM + '/manga/getMangasConsultResult', {
      'filter[generes][]': '-1', 'filter[queryString]': query, 'filter[skip]': '0',
      'filter[take]': '24', 'filter[sortby]': '1', 'filter[broadcastStatus]': '0',
      'filter[onlyFavorites]': 'false', d: ''
    }, { referer: IM + '/' })
    const results = []
    const seen = new Set()
    const re = /<a href="\/ver\/manga\/([^/"]+)\/([0-9a-f-]{36})"[^>]*>([\s\S]*?)<\/a>/gi
    let m
    while ((m = re.exec(html)) !== null) {
      const [, slug, id, block] = m
      if (seen.has(id)) continue
      seen.add(id)
      const h4 = block.match(/<h4[^>]*>([\s\S]*?)<\/h4>/i)
      const title = (h4 ? stripTags(h4[1]) : decodeURIComponent(slug).replace(/-/g, ' ')) || slug
      results.push({ id, slug, title, coverUrl: `${IM_THUMBS}/thumbnails/manga/${slug}/${id}`, source: 'inmanga' })
    }
    return results
  },
  async chapters(mangaId) {
    const raw = await getText(IM + `/chapter/getall?mangaIdentification=${mangaId}`, { headers: { 'X-Requested-With': 'XMLHttpRequest' }, referer: IM + '/' })
    let parsed
    try { parsed = JSON.parse(raw); if (parsed.data) parsed = JSON.parse(parsed.data) } catch { throw new Error('No se pudieron leer los capítulos de InManga.') }
    return (parsed.result || [])
      .map((c) => ({ id: c.Identification, chapter: c.FriendlyChapterNumber || String(c.Number), title: '', language: 'es', pages: c.PagesCount || 0, source: 'inmanga' }))
      .sort((a, b) => parseFloat(a.chapter || 0) - parseFloat(b.chapter || 0))
  },
  async pages({ chapterId }) {
    const h = await getText(IM + `/chapter/chapterIndexControls?identification=${chapterId}`, { headers: { 'X-Requested-With': 'XMLHttpRequest' }, referer: IM + '/' })
    const grab = (name) => {
      const tag = (h.match(new RegExp(`<input[^>]*\\bid="${name}"[^>]*>`, 'i')) || [])[0] || ''
      return (tag.match(/value="([0-9a-f-]{36})"/i) || [])[1] || ''
    }
    const mangaId = grab('MangaIdentification').toLowerCase()
    const cid = (grab('ChapterIdentification') || chapterId).toLowerCase()
    const pageIds = [...h.matchAll(/<img[^>]*ImageContainer[^>]*>/gi)].map((m) => (m[0].match(/id="([0-9a-f-]{36})"/i) || [])[1]).filter(Boolean)
    if (!mangaId || !pageIds.length) throw new Error('No se pudieron obtener las páginas del capítulo en InManga.')
    return { urls: pageIds.map((p) => `${IM_CDN}/i/m/${mangaId}/c/${cid}/o/${p.toLowerCase()}.jpg`), referer: IM + '/' }
  }
}

// ---------------- MangaMx ----------------
const MX = 'https://manga-oni.com'
const mangamx = {
  id: 'mangamx',
  async search(query) {
    const html = await getText(MX + '/buscar' + qs({ q: query }), { referer: MX + '/' })
    const results = []
    const seen = new Set()
    const re = /<a[^>]+href="(https?:\/\/manga-oni\.com\/manga\/[^"]+)"[^>]*>([\s\S]*?)<\/a>/gi
    let m
    while ((m = re.exec(html)) !== null) {
      const url = m[1], inner = m[2]
      const slug = (url.match(/\/manga\/([^/]+)/) || [])[1] || ''
      if (!slug || seen.has(url)) continue
      seen.add(url)
      const alt = (inner.match(/alt="([^"]+)"/i) || [])[1]
      const title = (alt || stripTags(inner) || decodeURIComponent(slug).replace(/-/g, ' ')).trim()
      const cover = (inner.match(/(?:data-src|src)="([^"]+)"/i) || [])[1] || ''
      results.push({ id: url, slug, title, coverUrl: cover, source: 'mangamx' })
    }
    return results
  },
  async chapters(mangaUrl) {
    const html = await getText(mangaUrl, { referer: MX + '/' })
    const seen = new Set()
    const chapters = []
    const re = /<a[^>]+href="(https?:\/\/manga-oni\.com\/lector\/[^"]+)"[^>]*>([\s\S]*?)<\/a>/gi
    let m
    while ((m = re.exec(html)) !== null) {
      const url = m[1]
      if (seen.has(url)) continue
      seen.add(url)
      const inner = m[2]
      const num = (inner.match(/data-num="([\d.]+)"/i) || [])[1] || (url.match(/\/lector\/[^/]+\/([\d.]+)/) || [])[1] || '0'
      chapters.push({ id: url, chapter: num, title: '', language: 'es', pages: 0, source: 'mangamx' })
    }
    return chapters.sort((a, b) => parseFloat(a.chapter || 0) - parseFloat(b.chapter || 0))
  },
  async pages({ chapterId }) {
    const html = await getText(chapterId, { referer: MX + '/' })
    const script = (html.match(/<script[^>]*>([^<]*unicap[^<]*)<\/script>/i) || [])[1] || ''
    const b64 = (script.match(/'([^']+)'/) || [])[1]
    if (!b64) throw new Error('No se pudieron leer las páginas del capítulo en MangaMx.')
    let decoded = ''
    for (let drop = 0; drop <= 6 && !decoded.includes('||'); drop++) {
      try { const d = atob(b64.slice(0, b64.length - drop)); if (d.includes('||') && d.includes('[')) decoded = d } catch { /* siguiente */ }
    }
    if (!decoded) throw new Error('No se pudo decodificar la lista de páginas en MangaMx.')
    const imgPath = decoded.split('||')[0]
    const files = decoded.substring(decoded.indexOf('[') + 1, decoded.indexOf(']')).split(',').map((x) => x.replace(/"/g, '').trim()).filter(Boolean)
    if (!files.length) throw new Error('El capítulo no tiene páginas (MangaMx).')
    return { urls: files.map((f) => imgPath + f), referer: MX + '/' }
  }
}

const CONNECTORS = { mangadex, inmanga, mangamx }
const ORDER = [mangadex, inmanga, mangamx]

export function getConnector(id) { return CONNECTORS[id] || mangadex }

export async function searchAll(query) {
  const q = norm(query)
  const lists = await Promise.all(ORDER.map((c) => c.search(query).catch(() => [])))
  const byTitle = new Map()
  let i = 0
  for (const list of lists) {
    for (const r of list) {
      const k = norm(r.title)
      if (!k) continue
      const ex = byTitle.get(k)
      if (!ex) byTitle.set(k, { r, idx: i++ })
      else if (!ex.r.coverUrl && r.coverUrl) ex.r = r
    }
  }
  // Ranking: el título original/principal primero (coincidencia exacta), luego
  // los que empiezan igual (spin-offs: "X 0", "X Gaiden"…), luego el resto en
  // el orden de relevancia de la fuente.
  const scored = [...byTitle.values()].map(({ r, idx }) => {
    const t = norm(r.title)
    let s = 0
    if (t === q) s += 10000
    else if ((r.altTitles || []).some((a) => norm(a) === q)) s += 8000
    else if (t.startsWith(q)) s += 5000
    else if (t.includes(q)) s += 2000
    return { r, s: s - idx }
  })
  return scored.sort((a, b) => b.s - a.s).map((x) => x.r)
}

// Caché en memoria (10 min): volver a Inicio no re-pide las listas.
const listCache = new Map() // key -> { at, items }
export function clearListCache() { listCache.clear() }
async function cached(key, fetcher) {
  const hit = listCache.get(key)
  if (hit && Date.now() - hit.at < 10 * 60_000) return hit.items
  const items = await fetcher().catch(() => [])
  if (items.length) listCache.set(key, { at: Date.now(), items })
  return items
}

export async function popular() {
  return cached('popular', () => mangadex.popular(48))
}

export async function topRated() {
  return cached('topRated', () => mangadex.topRated(48))
}

export async function genreTags() {
  return cached('tags', () => mangadex.tags())
}

export async function byTag(tagId) {
  return cached('tag:' + tagId, () => mangadex.byTag(tagId))
}

export { norm }
