import { CapacitorHttp } from '@capacitor/core'

// Capa de red para el móvil. CapacitorHttp ejecuta las peticiones desde el
// código NATIVO de Android (OkHttp), no desde el WebView, lo que evita CORS y
// usa el DNS del sistema (Android suele traer "DNS privado" con DoH, así que el
// bloqueo DNS del ISP normalmente no aplica en el teléfono).

// MangaDex EXIGE un User-Agent honesto de app y devuelve 400 si un cliente
// no-navegador finge ser Chrome (lo detecta por fingerprint TLS). Los sitios
// con scraping (InManga/MangaOni) esperan lo contrario: un UA de navegador.
const UA_APP = 'TintaManga/1.0 (Android; +https://github.com/Gabolunn/Tinta-Manga)'
const UA_BROWSER =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36'
const pickUA = (url) => /mangadex\.(org|network)/i.test(url) ? UA_APP : UA_BROWSER

/** Serializa params respetando arrays como `clave[]=a&clave[]=b` (MangaDex). */
export function qs(params = {}) {
  const parts = []
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null) continue
    if (Array.isArray(v)) for (const item of v) parts.push(`${encodeURIComponent(k)}=${encodeURIComponent(item)}`)
    else parts.push(`${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
  }
  return parts.length ? '?' + parts.join('&') : ''
}

// CapacitorHttp no lanza en 4xx/5xx: sin esto, un error de la fuente se
// intentaría parsear como si fuera una respuesta válida.
function ensureOk(res, url) {
  if (!res || typeof res.status !== 'number' || res.status < 200 || res.status >= 400) {
    const status = res?.status ?? 'sin respuesta'
    throw new Error(`Error de red (${status}) en ${new URL(url).hostname}`)
  }
  return res
}

export async function getText(url, { headers = {}, referer } = {}) {
  const res = await CapacitorHttp.request({
    method: 'GET',
    url,
    headers: { 'User-Agent': pickUA(url), ...(referer ? { Referer: referer } : {}), ...headers },
    responseType: 'text'
  })
  ensureOk(res, url)
  return typeof res.data === 'string' ? res.data : JSON.stringify(res.data)
}

export async function getJson(url, { headers = {}, referer } = {}) {
  const res = await CapacitorHttp.request({
    method: 'GET',
    url,
    headers: { 'User-Agent': pickUA(url), ...(referer ? { Referer: referer } : {}), ...headers },
    responseType: 'json'
  })
  ensureOk(res, url)
  return typeof res.data === 'string' ? JSON.parse(res.data) : res.data
}

export async function postForm(url, bodyObj, { headers = {}, referer } = {}) {
  const body = Object.entries(bodyObj).map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join('&')
  const res = await CapacitorHttp.request({
    method: 'POST',
    url,
    headers: {
      'User-Agent': pickUA(url),
      'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
      'X-Requested-With': 'XMLHttpRequest',
      ...(referer ? { Referer: referer } : {}),
      ...headers
    },
    data: body,
    responseType: 'text'
  })
  ensureOk(res, url)
  return typeof res.data === 'string' ? res.data : JSON.stringify(res.data)
}

const imgCache = new Map()

/** Imagen cruda (base64 + content-type), para guardar en disco (descargas). */
export async function fetchImageRaw(url, referer = 'https://mangadex.org/') {
  const res = await CapacitorHttp.request({
    method: 'GET',
    url,
    headers: { 'User-Agent': pickUA(url), Referer: referer },
    responseType: 'blob'
  })
  if (res.status < 200 || res.status >= 400) throw new Error(`HTTP ${res.status}`)
  const ct = (res.headers?.['Content-Type'] || res.headers?.['content-type'] || 'image/jpeg').split(';')[0]
  const b64 = typeof res.data === 'string' ? res.data : ''
  if (!b64) throw new Error('respuesta vacía')
  return { b64, ct }
}

/**
 * Descarga una imagen por HTTP nativo y la devuelve como data URL (base64).
 * Reintenta una vez ante fallo transitorio; si vuelve a fallar devuelve '' y
 * el lector muestra "toca para reintentar" (los fallos nunca se cachean).
 */
export async function fetchImageDataUrl(url, referer = 'https://mangadex.org/') {
  if (!url) return ''
  if (imgCache.has(url)) return imgCache.get(url)
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await CapacitorHttp.request({
        method: 'GET',
        url,
        headers: { 'User-Agent': pickUA(url), Referer: referer },
        responseType: 'blob' // en Android devuelve base64 en res.data
      })
      if (res.status < 200 || res.status >= 400) throw new Error(`HTTP ${res.status}`)
      const ct = res.headers?.['Content-Type'] || res.headers?.['content-type'] || 'image/jpeg'
      const b64 = typeof res.data === 'string' ? res.data : ''
      if (!b64) throw new Error('respuesta vacía')
      const dataUrl = `data:${ct.split(';')[0]};base64,${b64}`
      if (imgCache.size > 500) imgCache.clear()
      imgCache.set(url, dataUrl)
      return dataUrl
    } catch {
      if (attempt === 0) await new Promise((r) => setTimeout(r, 600))
    }
  }
  return ''
}
