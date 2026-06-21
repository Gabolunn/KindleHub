import fs from 'fs'
import path from 'path'
import archiver from 'archiver'

/** Empaqueta una lista de archivos en un ZIP/CBZ, preservando el orden. */
export function zipFiles(filePaths, destZip) {
  return new Promise((resolve, reject) => {
    fs.mkdirSync(path.dirname(destZip), { recursive: true })
    const output = fs.createWriteStream(destZip)
    const archive = archiver('zip', { zlib: { level: 5 } })
    output.on('close', resolve)
    archive.on('error', reject)
    archive.pipe(output)
    for (const f of filePaths) {
      archive.file(f, { name: path.basename(f) })
    }
    archive.finalize()
  })
}
