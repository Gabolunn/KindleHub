import axios from 'axios'

const BASE = 'https://standardebooks.org'

const http = axios.create({
  baseURL: BASE,
  timeout: 30000,
  headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' }
})

/**
 * Parsea un bloque <li typeof="schema:Book"> del HTML de Standard Ebooks
 * y devuelve un objeto libro con URLs de descarga construidas desde el slug.
 */
function parseLi(html) {
  // Slug del libro, ej: "edgar-allan-poe/poetry"
  const slugM = html.match(/about="\/ebooks\/([^"]+)"/)
  const slug = slugM ? slugM[1].replace(/\/$/, '') : null
  if (!slug) return null

  // Cover: encuentra el <img property="schema:image"> y extrae su src (src aparece antes que property)
  const imgTagM = html.match(/<img\s[^>]*property="schema:image"[^>]*>/)
  const imgSrcM = imgTagM ? imgTagM[0].match(/src="([^"]+)"/) : null
  const coverUrl = imgSrcM ? BASE + imgSrcM[1] : ''

  // Todos los schema:name: [0] = título, [1] = autor
  const names = [...html.matchAll(/property="schema:name">([^<]+)<\/span>/g)].map((m) => m[1].trim())
  const title = names[0] || ''
  const author = names[1] || ''

  if (!title) return null

  // Las URLs de descarga siguen el patrón: /ebooks/{slug}/downloads/{fileBase}.{ext}
  // Regla: cada segmento del slug se une con '_', y los '_' DENTRO de cada segmento
  // (que separan múltiples traductores) se convierten en '-'.
  const fileBase = slug.split('/').map((s) => s.replace(/_/g, '-')).join('_')
  const dlBase = `${BASE}/ebooks/${slug}/downloads/${fileBase}`

  return {
    id: 'se-' + slug,
    source: 'Standard Ebooks',
    title,
    author,
    coverUrl,
    downloads: {
      epub: `${dlBase}.epub`,
      azw3: `${dlBase}.azw3`
    },
    preferredFormat: 'epub'
  }
}

/**
 * Busca en Standard Ebooks scrapeando su página de búsqueda HTML.
 * Devuelve clásicos de dominio público con EPUB + AZW3 para Kindle.
 */
export async function searchStandardEbooks(query) {
  if (!query?.trim()) return []
  const { data } = await http.get('/ebooks', { params: { query }, responseType: 'text' })

  const results = []
  for (const m of data.matchAll(/<li\s+typeof="schema:Book"([\s\S]*?)<\/li>/gi)) {
    const e = parseLi(m[0])
    if (e) results.push(e)
  }
  return results
}
