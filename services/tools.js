import { execFile } from 'child_process'
import { promisify } from 'util'
import fs from 'fs'
import os from 'os'
import path from 'path'
import { getSettingsInternal } from './settings.js'

const execFileAsync = promisify(execFile)

const cache = { calibre: undefined, kcc: undefined, previewer: undefined }

function setting(key) {
  try {
    return getSettingsInternal()[key] || ''
  } catch {
    return ''
  }
}

function isPathLike(s) {
  return s.includes('/') || s.includes('\\')
}

async function execOk(bin, args, timeout = 15000) {
  try {
    await execFileAsync(bin, args, { timeout })
    return true
  } catch {
    return false
  }
}

// ---------- Calibre (ebook-convert) ----------
const CALIBRE_PATHS = [
  'ebook-convert',
  'C:/Program Files/Calibre2/ebook-convert.exe',
  'C:/Program Files (x86)/Calibre2/ebook-convert.exe',
  '/Applications/calibre.app/Contents/MacOS/ebook-convert',
  '/usr/bin/ebook-convert',
  '/usr/local/bin/ebook-convert'
]

export async function findCalibre(force = false) {
  if (!force && cache.calibre !== undefined) return cache.calibre
  const manual = setting('calibrePath')
  for (const c of [manual, ...CALIBRE_PATHS].filter(Boolean)) {
    if (isPathLike(c) && !fs.existsSync(c)) continue
    if (await execOk(c, ['--version'])) {
      cache.calibre = c
      return c
    }
  }
  cache.calibre = null
  return null
}

export async function isCalibreAvailable() {
  return !!(await findCalibre())
}

// ---------- Kindle Comic Converter (kcc-c2e) ----------
const KCC_PATHS = [
  'kcc-c2e',
  'kcc-c2e.exe',
  'C:/Program Files/Kindle Comic Converter/kcc-c2e.exe'
]

export async function findKcc(force = false) {
  if (!force && cache.kcc !== undefined) return cache.kcc
  const manual = setting('kccPath')
  // Si el usuario fijó una ruta y existe, confiamos en ella (evita abrir GUI).
  if (manual && (!isPathLike(manual) || fs.existsSync(manual))) {
    cache.kcc = manual
    return manual
  }
  for (const c of KCC_PATHS) {
    if (isPathLike(c) && !fs.existsSync(c)) continue
    if (await execOk(c, ['--version'])) {
      cache.kcc = c
      return c
    }
  }
  cache.kcc = null
  return null
}

// ---------- Kindle Previewer 3 ----------
// No se ejecuta para detectar (abriría la GUI): solo se comprueba que exista.
function previewerCandidates() {
  const list = []
  if (process.platform === 'win32') {
    list.push(path.join(os.homedir(), 'AppData', 'Local', 'Amazon', 'Kindle Previewer 3', 'Kindle Previewer 3.exe'))
  } else if (process.platform === 'darwin') {
    list.push('/Applications/Kindle Previewer 3.app/Contents/MacOS/Kindle Previewer 3')
  }
  return list
}

export async function findKindlePreviewer(force = false) {
  if (!force && cache.previewer !== undefined) return cache.previewer
  const manual = setting('previewerPath')
  for (const c of [manual, ...previewerCandidates()].filter(Boolean)) {
    if (fs.existsSync(c)) {
      cache.previewer = c
      return c
    }
  }
  cache.previewer = null
  return null
}

/** Estado de las tres herramientas para mostrar en la UI. */
export async function getToolsStatus() {
  const [calibre, kcc, previewer] = await Promise.all([
    findCalibre(true),
    findKcc(true),
    findKindlePreviewer(true)
  ])
  return {
    calibre: { available: !!calibre, path: calibre || '' },
    kcc: { available: !!kcc, path: kcc || '' },
    previewer: { available: !!previewer, path: previewer || '' }
  }
}

export function clearToolCache() {
  cache.calibre = undefined
  cache.kcc = undefined
  cache.previewer = undefined
}
