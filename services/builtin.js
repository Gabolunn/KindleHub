import fs from 'fs'
import path from 'path'
import AdmZip from 'adm-zip'
import { PDFDocument } from 'pdf-lib'

const IMG_RE = /\.(jpe?g|png)$/i
const READER_IMG_RE = /\.(jpe?g|png|webp|gif)$/i

/**
 * Construye un lector HTML autocontenido (imágenes embebidas en base64)
 * para ver un CBZ dentro de la app, sin Kindle ni visores externos.
 * @returns {string} ruta del .html generado
 */
export function cbzToReaderHtml(cbzPath, outDir, title = 'Vista previa') {
  if (!fs.existsSync(cbzPath)) throw new Error('No se encontró el archivo: ' + cbzPath)
  fs.mkdirSync(outDir, { recursive: true })

  const zip = new AdmZip(cbzPath)
  const entries = zip
    .getEntries()
    .filter((e) => !e.isDirectory && READER_IMG_RE.test(e.entryName))
    .sort((a, b) => a.entryName.localeCompare(b.entryName, undefined, { numeric: true, sensitivity: 'base' }))
  if (entries.length === 0) throw new Error('El archivo no contiene imágenes.')

  const imgs = entries
    .map((e) => {
      const ext = path.extname(e.entryName).slice(1).toLowerCase()
      const mime = ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : ext === 'gif' ? 'image/gif' : 'image/jpeg'
      return `<img src="data:${mime};base64,${e.getData().toString('base64')}">`
    })
    .join('')

  const safeTitle = String(title).replace(/[<&>"]/g, '')
  const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>${safeTitle}</title>
<style>html,body{margin:0;background:#14110c}
body{display:flex;flex-direction:column;align-items:center;padding:18px 0 70px;gap:6px}
img{max-width:880px;width:100%;height:auto;display:block;box-shadow:0 6px 22px rgba(0,0,0,.55)}
.end{color:#8a8174;font-family:'Segoe UI',sans-serif;font-size:13px;margin-top:22px;letter-spacing:.05em}</style></head>
<body>${imgs}<div class="end">— FIN —</div></body></html>`

  const outPath = path.join(outDir, `reader-${path.basename(cbzPath, path.extname(cbzPath))}.html`)
  fs.writeFileSync(outPath, html, 'utf-8')
  return outPath
}

/**
 * Conversor integrado (sin Calibre ni KCC): convierte un CBZ a PDF.
 * El Kindle lee PDF por USB, así que esto funciona "llave en mano".
 * @returns {Promise<string>} ruta del PDF generado
 */
export async function cbzToPdf(cbzPath, outDir) {
  if (!fs.existsSync(cbzPath)) {
    throw new Error('No se encontró el archivo a convertir: ' + cbzPath)
  }
  const dir = outDir || path.dirname(cbzPath)
  fs.mkdirSync(dir, { recursive: true })

  let entries
  try {
    const zip = new AdmZip(cbzPath)
    entries = zip
      .getEntries()
      .filter((e) => !e.isDirectory && IMG_RE.test(e.entryName))
      .sort((a, b) => a.entryName.localeCompare(b.entryName, undefined, { numeric: true, sensitivity: 'base' }))
  } catch {
    throw new Error('No se pudo leer el CBZ (¿formato CBR? El conversor integrado solo soporta CBZ).')
  }
  if (entries.length === 0) {
    throw new Error('El archivo no contiene imágenes.')
  }

  const pdf = await PDFDocument.create()
  let added = 0
  for (const entry of entries) {
    try {
      const buf = entry.getData()
      const isPng = /\.png$/i.test(entry.entryName)
      const img = isPng ? await pdf.embedPng(buf) : await pdf.embedJpg(buf)
      const page = pdf.addPage([img.width, img.height])
      page.drawImage(img, { x: 0, y: 0, width: img.width, height: img.height })
      added++
    } catch {
      // Si una imagen concreta falla (formato raro), intentamos el otro decodificador.
      try {
        const buf = entry.getData()
        const isPng = /\.png$/i.test(entry.entryName)
        const img = isPng ? await pdf.embedJpg(buf) : await pdf.embedPng(buf)
        const page = pdf.addPage([img.width, img.height])
        page.drawImage(img, { x: 0, y: 0, width: img.width, height: img.height })
        added++
      } catch {
        /* página ilegible: se omite */
      }
    }
  }

  if (added === 0) {
    throw new Error('No se pudo incrustar ninguna página en el PDF.')
  }

  const bytes = await pdf.save()
  const out = path.join(dir, path.basename(cbzPath, path.extname(cbzPath)) + '.pdf')
  fs.writeFileSync(out, bytes)
  return out
}
