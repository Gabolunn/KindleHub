import mangadex from './mangadex.js'
import inmanga from './inmanga.js'
import mangamx from './mangamx.js'

// Registro de fuentes de manga (estilo HakuNeko, pero limpio).
// Para añadir una fuente nueva: crea su conector y agrégalo aquí.
const CONNECTORS = [mangadex, inmanga, mangamx]
const MAP = Object.fromEntries(CONNECTORS.map((c) => [c.id, c]))

export function listConnectors() {
  return CONNECTORS
}

/** Devuelve el conector pedido, o el principal si no se especifica. */
export function getConnector(id) {
  if (id && MAP[id]) return MAP[id]
  return CONNECTORS.find((c) => c.primary) || CONNECTORS[0]
}
