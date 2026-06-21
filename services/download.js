import fs from 'fs'
import path from 'path'
import axios from 'axios'

export const USER_AGENT = 'KindleHub/1.0 (Electron desktop app)'

/** Sanitiza un nombre para usarlo como archivo en Windows/Mac. */
export function safeName(name) {
  return String(name || 'archivo')
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 150)
}

/**
 * Descarga un archivo a disco con progreso.
 * onProgress({ received, total, percent })
 */
export async function downloadFile(url, destPath, { onProgress, headers } = {}) {
  fs.mkdirSync(path.dirname(destPath), { recursive: true })

  const response = await axios.get(url, {
    responseType: 'stream',
    timeout: 60000,
    maxRedirects: 5,
    headers: { 'User-Agent': USER_AGENT, ...headers }
  })

  const total = Number(response.headers['content-length']) || 0
  let received = 0

  await new Promise((resolve, reject) => {
    const writer = fs.createWriteStream(destPath)
    response.data.on('data', (chunk) => {
      received += chunk.length
      if (onProgress) {
        onProgress({
          received,
          total,
          percent: total ? Math.round((received / total) * 100) : null
        })
      }
    })
    response.data.on('error', reject)
    writer.on('error', reject)
    writer.on('finish', resolve)
    response.data.pipe(writer)
  })

  return destPath
}
