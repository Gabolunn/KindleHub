import axios from 'axios'
import { dohHttpsAgent } from './doh.js'
import { USER_AGENT } from './download.js'

// Trae una imagen (p. ej. portada de MangaDex) desde el proceso principal,
// usando DoH para saltarse el bloqueo DNS, y la devuelve como data URL para
// que el renderer pueda mostrarla aunque el navegador no resuelva el dominio.

const cache = new Map() // url -> dataURL

export async function fetchImageDataUrl(url, referer = 'https://mangadex.org/') {
  if (!url) return ''
  if (cache.has(url)) return cache.get(url)
  try {
    const r = await axios.get(url, {
      responseType: 'arraybuffer',
      timeout: 20000,
      headers: { 'User-Agent': USER_AGENT, Referer: referer },
      httpsAgent: dohHttpsAgent
    })
    const ct = r.headers['content-type'] || 'image/jpeg'
    const dataUrl = `data:${ct};base64,${Buffer.from(r.data).toString('base64')}`
    if (cache.size > 600) cache.clear()
    cache.set(url, dataUrl)
    return dataUrl
  } catch {
    return ''
  }
}
