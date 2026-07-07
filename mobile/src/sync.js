// Fusión del seguimiento local con el remoto. Reglas conservadoras: nunca se
// pierde nada — uniones por clave y, ante conflicto, gana el más reciente.

export function mergeTrack(local = {}, remote = {}) {
  const out = { follows: {}, progress: {}, read: {}, history: [] }

  // Seguidas: unión; en conflicto gana la de lastSeenMax mayor (más avanzada).
  const fKeys = new Set([...Object.keys(local.follows || {}), ...Object.keys(remote.follows || {})])
  for (const k of fKeys) {
    const a = (local.follows || {})[k]
    const b = (remote.follows || {})[k]
    out.follows[k] = !a ? b : !b ? a : ((b.lastSeenMax || 0) > (a.lastSeenMax || 0) ? b : a)
  }

  // Progreso: por serie, gana el updatedAt más reciente.
  const pKeys = new Set([...Object.keys(local.progress || {}), ...Object.keys(remote.progress || {})])
  for (const k of pKeys) {
    const a = (local.progress || {})[k]
    const b = (remote.progress || {})[k]
    out.progress[k] = !a ? b : !b ? a : ((b.updatedAt || 0) > (a.updatedAt || 0) ? b : a)
  }

  // Leídos: unión de mapas por serie (un capítulo leído en cualquier lado, leído queda).
  const rKeys = new Set([...Object.keys(local.read || {}), ...Object.keys(remote.read || {})])
  for (const k of rKeys) {
    out.read[k] = { ...(remote.read || {})[k], ...(local.read || {})[k] }
  }

  // Historial: concatenar, deduplicar por serie+capítulo conservando el más
  // reciente, ordenar por fecha y limitar a 200.
  const seen = new Map()
  for (const h of [...(local.history || []), ...(remote.history || [])]) {
    if (!h || !h.key) continue
    const id = h.key + '::' + h.chapterNum
    const ex = seen.get(id)
    if (!ex || (h.at || 0) > (ex.at || 0)) seen.set(id, h)
  }
  out.history = [...seen.values()].sort((a, b) => (b.at || 0) - (a.at || 0)).slice(0, 200)

  return out
}
