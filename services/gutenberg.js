import axios from 'axios'
import { USER_AGENT } from './download.js'

// Gutendex es la API JSON oficial para Project Gutenberg.
// (https://gutendex.com) La página /ebooks/search/ de gutenberg.org es HTML.
const API = 'https://gutendex.com'

const http = axios.create({
  baseURL: API,
  timeout: 30000,
  headers: { 'User-Agent': USER_AGENT }
})

function pickDownloads(formats) {
  // Elige las mejores URLs de descarga disponibles.
  const out = {}
  for (const [mime, url] of Object.entries(formats || {})) {
    if (mime.includes('epub')) out.epub = url
    else if (mime.includes('x-mobipocket')) out.mobi = url
    else if (mime === 'application/pdf') out.pdf = url
    else if (mime.startsWith('text/plain') && !out.txt) out.txt = url
    else if (mime.startsWith('image/jpeg') && !out.cover) out.cover = url
  }
  return out
}

/** Busca libros en Project Gutenberg. */
export async function searchGutenberg(query) {
  if (!query || !query.trim()) return []
  const { data } = await http.get('/books', { params: { search: query } })
  return (data.results || []).map((b) => {
    const downloads = pickDownloads(b.formats)
    return {
      id: 'gutenberg-' + b.id,
      source: 'Project Gutenberg',
      title: b.title,
      author: (b.authors || []).map((a) => a.name).join(', '),
      languages: b.languages || [],
      coverUrl: downloads.cover || '',
      downloads,
      // Formato por defecto preferido para descargar.
      preferredFormat: downloads.epub ? 'epub' : downloads.pdf ? 'pdf' : downloads.txt ? 'txt' : null
    }
  })
}
