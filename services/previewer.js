import { execFile, spawn } from 'child_process'
import { promisify } from 'util'
import fs from 'fs'
import path from 'path'
import { findKindlePreviewer } from './tools.js'

const execFileAsync = promisify(execFile)

/**
 * Abre Kindle Previewer (GUI) con un archivo para previsualizarlo.
 * No bloquea: lanza el proceso y vuelve.
 */
export async function openPreview(filePath) {
  const bin = await findKindlePreviewer()
  if (!bin) {
    throw new Error('Kindle Previewer no encontrado. Instálalo o configúralo en Ajustes.')
  }
  if (!fs.existsSync(filePath)) {
    throw new Error('El archivo a previsualizar no existe.')
  }
  const child = spawn(bin, [filePath], { detached: true, stdio: 'ignore' })
  child.unref()
  return true
}

/**
 * Convierte con el motor oficial de Amazon (Kindle Previewer CLI).
 * Útil para EPUB -> AZW3/KFX. Devuelve la ruta del archivo generado.
 */
export async function convertWithPreviewer(inputPath, { outDir } = {}) {
  const bin = await findKindlePreviewer()
  if (!bin) {
    throw new Error('Kindle Previewer no encontrado. Instálalo o configúralo en Ajustes.')
  }
  if (!fs.existsSync(inputPath)) {
    throw new Error('No se encontró el archivo a convertir: ' + inputPath)
  }
  const dir = outDir || path.join(path.dirname(inputPath), 'kp-out')
  fs.mkdirSync(dir, { recursive: true })

  await execFileAsync(bin, [inputPath, '-convert', '-output', dir], {
    timeout: 1000 * 60 * 10,
    maxBuffer: 1024 * 1024 * 64
  })

  // Kindle Previewer deja .azw3 / .kfx en la carpeta de salida.
  const out = walk(dir).filter((f) => /\.(azw3|kfx|mobi)$/i.test(f))
  if (out.length === 0) {
    throw new Error('Kindle Previewer terminó pero no se encontró el archivo convertido.')
  }
  out.sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs)
  return out[0]
}

function walk(dir) {
  const result = []
  let entries = []
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true })
  } catch {
    return result
  }
  for (const e of entries) {
    const full = path.join(dir, e.name)
    if (e.isDirectory()) result.push(...walk(full))
    else result.push(full)
  }
  return result
}
