import { Filesystem, Directory, Encoding } from '@capacitor/filesystem'
import { Share } from '@capacitor/share'
import { Preferences } from '@capacitor/preferences'

// Copia de seguridad del estado local (seguimiento + ajustes). Las descargas
// NO se incluyen: sus archivos no viajan en un JSON y se pueden re-descargar.

const KEYS = ['kh-tracking', 'kh-settings']

async function snapshot() {
  const data = { app: 'tinta-manga', version: 1, at: Date.now() }
  for (const k of KEYS) data[k] = (await Preferences.get({ key: k })).value || null
  return data
}

/** Exporta la copia por la hoja de compartir (Drive, Files, correo…). */
export async function exportBackup() {
  const json = JSON.stringify(await snapshot())
  const fileName = `TintaManga-copia-${new Date().toISOString().slice(0, 10)}.json`
  await Filesystem.writeFile({ path: fileName, data: json, directory: Directory.Cache, encoding: Encoding.UTF8 })
  const { uri } = await Filesystem.getUri({ path: fileName, directory: Directory.Cache })
  await Share.share({ title: fileName, files: [uri], dialogTitle: 'Guardar copia de seguridad' })
}

/** Restaura una copia desde el texto del JSON. Devuelve la fecha de la copia. */
export async function importBackup(jsonText) {
  let data
  try { data = JSON.parse(jsonText) } catch { throw new Error('El archivo no es un JSON válido.') }
  if (data.app !== 'tinta-manga') throw new Error('El archivo no es una copia de Tinta Manga.')
  for (const k of KEYS) {
    if (typeof data[k] === 'string' && data[k]) await Preferences.set({ key: k, value: data[k] })
  }
  return data.at || 0
}

/** Copia automática silenciosa al arrancar (protege de corrupción de datos). */
export async function autoBackup() {
  try {
    const json = JSON.stringify(await snapshot())
    await Filesystem.writeFile({ path: 'backups/auto.json', data: json, directory: Directory.Data, recursive: true, encoding: Encoding.UTF8 })
  } catch { /* mejor esfuerzo */ }
}

/** Restaura la copia automática interna (por si el import manual falla). */
export async function readAutoBackup() {
  const { data } = await Filesystem.readFile({ path: 'backups/auto.json', directory: Directory.Data, encoding: Encoding.UTF8 })
  return data
}
