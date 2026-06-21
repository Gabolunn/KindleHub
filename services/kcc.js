import { execFile } from 'child_process'
import { promisify } from 'util'
import fs from 'fs'
import path from 'path'
import { findKcc } from './tools.js'

const execFileAsync = promisify(execFile)

/**
 * Convierte un cómic/manga con Kindle Comic Converter (kcc-c2e).
 * Para MOBI/AZW3/KFX, KCC se apoya internamente en Calibre.
 *
 * @param {string} inputPath  CBZ/CBR/PDF/carpeta de imágenes
 * @param {object} opts
 * @param {string} opts.profile   perfil de dispositivo (p. ej. KPW34, KPW5, K11, KS, KO)
 * @param {string} opts.format    mobi | epub | cbz | kfx
 * @param {string} opts.outDir    carpeta de salida
 * @param {boolean} opts.mangaMode  modo manga (derecha→izquierda)
 * @returns {Promise<string>} ruta del archivo generado
 */
export async function convertWithKcc(inputPath, { profile = 'KPW34', format = 'mobi', outDir, mangaMode = true } = {}) {
  const bin = await findKcc()
  if (!bin) {
    throw new Error('Kindle Comic Converter (kcc-c2e) no encontrado. Configúralo en Ajustes.')
  }
  if (!fs.existsSync(inputPath)) {
    throw new Error('No se encontró el archivo a convertir: ' + inputPath)
  }

  const dir = outDir || path.dirname(inputPath)
  fs.mkdirSync(dir, { recursive: true })
  const wantExt = '.' + format.toLowerCase()

  // Tomamos una foto del directorio para detectar el archivo nuevo.
  const before = new Set(safeReaddir(dir))

  const args = ['-p', profile, '-f', format.toUpperCase(), '-o', dir]
  if (mangaMode) args.push('-m')
  args.push(inputPath)

  await execFileAsync(bin, args, {
    timeout: 1000 * 60 * 15,
    maxBuffer: 1024 * 1024 * 64
  })

  // Buscamos el archivo recién creado con la extensión esperada.
  const fresh = safeReaddir(dir)
    .filter((f) => !before.has(f) && f.toLowerCase().endsWith(wantExt))
    .map((f) => path.join(dir, f))

  if (fresh.length === 0) {
    throw new Error(`KCC terminó pero no se encontró el archivo ${format.toUpperCase()} de salida.`)
  }

  // El más reciente, por si hubo varios.
  fresh.sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs)
  return fresh[0]
}

function safeReaddir(dir) {
  try {
    return fs.readdirSync(dir)
  } catch {
    return []
  }
}
