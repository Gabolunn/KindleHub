import path from 'path'
import { convertFile } from './converter.js'
import { convertWithKcc } from './kcc.js'
import { cbzToPdf } from './builtin.js'
import { findKcc, findCalibre } from './tools.js'

/**
 * Convierte un archivo al formato Kindle eligiendo el mejor motor disponible.
 *
 * Manga/cómic (CBZ/CBR):
 *   1) KCC (mejor calidad, modo manga + perfil)        — si está instalado
 *   2) Calibre (MOBI/AZW3)                              — si está instalado
 *   3) Conversor integrado -> PDF (cero dependencias)  — SIEMPRE funciona
 *
 * Libros: Calibre si está; si no, se deja el original (EPUB/PDF ya sirven).
 *
 * @returns {Promise<{ outputPath: string, engine: string, format: string }>}
 */
export async function convertForKindle(inputPath, { type, format, outDir, profile = 'KPW34', engine = 'auto' } = {}) {
  const ext = path.extname(inputPath).toLowerCase()
  const isComic = ['.cbz', '.cbr'].includes(ext)
  const dir = outDir || path.dirname(inputPath)

  if (type === 'manga' || isComic) {
    const kcc = await findKcc()
    const calibre = await findCalibre()

    // 1) KCC
    if ((engine === 'kcc' || engine === 'auto') && kcc) {
      try {
        const out = await convertWithKcc(inputPath, { profile, format, outDir: dir, mangaMode: true })
        return { outputPath: out, engine: 'kcc', format }
      } catch (err) {
        if (engine === 'kcc') throw err
      }
    }

    // 2) Calibre (para formatos nativos distintos de PDF)
    if ((engine === 'calibre' || engine === 'auto') && calibre && format !== 'pdf') {
      try {
        const calFormat = format === 'kfx' ? 'azw3' : format
        const out = await convertFile(inputPath, calFormat, { outDir: dir })
        return { outputPath: out, engine: 'calibre', format: calFormat }
      } catch (err) {
        if (engine === 'calibre') throw err
      }
    }

    // 3) Conversor integrado -> PDF (siempre disponible, sin instalar nada)
    const out = await cbzToPdf(inputPath, dir)
    return { outputPath: out, engine: 'builtin', format: 'pdf' }
  }

  // Libros
  const calibre = await findCalibre()
  if (calibre) {
    const out = await convertFile(inputPath, format, { outDir: dir })
    return { outputPath: out, engine: 'calibre', format }
  }
  throw new Error(
    'Para convertir este libro necesitas Calibre. Los EPUB y PDF ya se pueden usar tal cual (PDF por USB, EPUB por email).'
  )
}
