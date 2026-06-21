import { execFile } from 'child_process'
import { promisify } from 'util'
import fs from 'fs'
import path from 'path'
import { findCalibre } from './tools.js'

const execFileAsync = promisify(execFile)

export { isCalibreAvailable, findCalibre } from './tools.js'

/**
 * Convierte un archivo a otro formato con Calibre.
 * Soporta CBZ/CBR/EPUB/PDF/MOBI -> EPUB/AZW3/MOBI/PDF.
 * Devuelve la ruta del archivo convertido.
 */
export async function convertFile(inputPath, outputFormat, { outDir } = {}) {
  const bin = await findCalibre()
  if (!bin) {
    throw new Error(
      'Calibre no está instalado o no se encontró "ebook-convert". ' +
        'Instálalo desde https://calibre-ebook.com y reinicia la app.'
    )
  }
  if (!fs.existsSync(inputPath)) {
    throw new Error('No se encontró el archivo a convertir: ' + inputPath)
  }

  const dir = outDir || path.dirname(inputPath)
  fs.mkdirSync(dir, { recursive: true })
  const baseName = path.basename(inputPath, path.extname(inputPath))
  const outputPath = path.join(dir, `${baseName}.${outputFormat}`)

  // Opciones específicas para cómic/manga (entrada CBZ/CBR).
  const ext = path.extname(inputPath).toLowerCase()
  const comicArgs =
    ext === '.cbz' || ext === '.cbr'
      ? ['--right2left', '--keep-aspect-ratio', '--output-profile', 'kindle_pw3']
      : []

  await execFileAsync(bin, [inputPath, outputPath, ...comicArgs], {
    timeout: 1000 * 60 * 10, // 10 min máx por conversión
    maxBuffer: 1024 * 1024 * 64
  })

  if (!fs.existsSync(outputPath)) {
    throw new Error('La conversión terminó pero no se generó el archivo de salida.')
  }
  return outputPath
}
