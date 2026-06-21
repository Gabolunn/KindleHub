import https from 'https'
import http from 'http'
import dns from 'dns'
import axios from 'axios'

// DNS-over-HTTPS: resuelve dominios bloqueados por el DNS del ISP
// (p. ej. MangaDex) usando resolutores públicos por HTTPS (puerto 443).

const TTL = 5 * 60 * 1000
const cache = new Map() // hostname -> { ips, expires }

const DOH_ENDPOINTS = [
  'https://cloudflare-dns.com/dns-query',
  'https://dns.google/resolve'
]

async function dohResolve(hostname) {
  const cached = cache.get(hostname)
  if (cached && cached.expires > Date.now()) return cached.ips

  for (const endpoint of DOH_ENDPOINTS) {
    try {
      const r = await axios.get(endpoint, {
        params: { name: hostname, type: 'A' },
        headers: { accept: 'application/dns-json' },
        timeout: 8000
      })
      const ips = (r.data.Answer || []).filter((a) => a.type === 1).map((a) => a.data)
      if (ips.length) {
        cache.set(hostname, { ips, expires: Date.now() + TTL })
        return ips
      }
    } catch {
      /* probar el siguiente resolutor */
    }
  }
  return []
}

// Dominios que sabemos bloqueados por el DNS del ISP: van DIRECTO por DoH
// (evita esperar a que el DNS del sistema falle, que es lento).
const FORCE_DOH = ['mangadex.org', 'mangadex.network']
function shouldForce(h) {
  return FORCE_DOH.some((s) => h === s || h.endsWith('.' + s))
}

function respond(ips, options, cb) {
  if (options && options.all) cb(null, ips.map((a) => ({ address: a, family: 4 })))
  else cb(null, ips[0], 4)
}

/**
 * lookup compatible con http(s).Agent.
 * 1) Si ya tenemos IPs en caché para el host, las usamos al instante.
 * 2) Hosts forzados (MangaDex) van directo por DoH.
 * 3) El resto usa el DNS del sistema y solo cae a DoH si falla.
 */
function dohLookup(hostname, options, callback) {
  const cached = cache.get(hostname)
  if (cached && cached.expires > Date.now() && cached.ips.length) {
    return respond(cached.ips, options, callback)
  }
  if (shouldForce(hostname)) {
    dohResolve(hostname)
      .then((ips) => (ips.length ? respond(ips, options, callback) : callback(new Error('DoH no pudo resolver ' + hostname))))
      .catch((e) => callback(e))
    return
  }
  dns.lookup(hostname, options, (err, address, family) => {
    if (!err) return callback(err, address, family)
    dohResolve(hostname)
      .then((ips) => (ips.length ? respond(ips, options, callback) : callback(err)))
      .catch(() => callback(err))
  })
}

export const dohHttpsAgent = new https.Agent({ lookup: dohLookup, keepAlive: true })
export const dohHttpAgent = new http.Agent({ lookup: dohLookup, keepAlive: true })
