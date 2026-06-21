import axios from 'axios'
import { USER_AGENT } from './download.js'

const SEARCH = 'https://openlibrary.org/search.json'
const COVERS = 'https://covers.openlibrary.org/b/id'
const IA_META = 'https://archive.org/metadata'

const http = axios.create({
  timeout: 30000,
  headers: { 'User-Agent': USER_AGENT }
})

/**
 * Busca en Open Library. Marca qué resultados podrían descargarse
 * directamente (los que tienen un identificador de Internet Archive
 * y son de acceso público).
 */
export async function searchOpenLibrary(query) {
  if (!query || !query.trim()) return []
  const { data } = await http.get(SEARCH, {
    params: {
      q: query,
      limit: 24,
      fields: 'key,title,author_name,cover_i,ia,first_publish_year,ebook_access,public_scan_b'
    }
  })

  return (data.docs || []).map((d) => {
    const ia = Array.isArray(d.ia) ? d.ia[0] : d.ia || null
    const downloadable = !!ia && (d.public_scan_b || d.ebook_access === 'public')
    return {
      id: 'openlibrary-' + (d.key || '').replace('/works/', ''),
      source: 'Open Library',
      title: d.title,
      author: (d.author_name || []).join(', '),
      year: d.first_publish_year || null,
      coverUrl: d.cover_i ? `${COVERS}/${d.cover_i}-M.jpg` : '',
      ia,
      // Si no es descargable directo, ofrecemos el enlace de lectura/préstamo.
      readUrl: 'https://openlibrary.org' + (d.key || ''),
      downloadable,
      ebookAccess: d.ebook_access || 'no_ebook'
    }
  })
}

/**
 * Resuelve la URL de descarga real desde Internet Archive para un item
 * con identificador `ia`. Devuelve { url, format } o lanza error claro.
 */
export async function resolveOpenLibraryDownload(ia, preferred = 'epub') {
  if (!ia) throw new Error('Este libro no tiene una descarga directa disponible.')
  const { data } = await http.get(`${IA_META}/${ia}`)
  const files = data.files || []

  const findExt = (ext) =>
    files.find((f) => f.name && f.name.toLowerCase().endsWith('.' + ext))

  const order = preferred === 'pdf' ? ['pdf', 'epub'] : ['epub', 'pdf']
  for (const ext of order) {
    const f = findExt(ext)
    if (f) {
      return {
        url: `https://archive.org/download/${ia}/${encodeURIComponent(f.name)}`,
        format: ext
      }
    }
  }
  throw new Error('No se encontró un EPUB o PDF descargable para este libro.')
}
