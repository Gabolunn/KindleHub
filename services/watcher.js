import fs from 'fs'
import path from 'path'
import chokidar from 'chokidar'

const SUPPORTED = ['.epub', '.pdf', '.cbz', '.cbr', '.mobi', '.azw3', '.txt']

let watcher = null

/**
 * Vigila una carpeta. Llama a onFile(filePath) por cada archivo nuevo
 * y estable (terminó de copiarse). Devuelve true si arrancó.
 */
export function startWatcher(folder, { onFile, onError } = {}) {
  stopWatcher()
  if (!folder) return false
  if (!fs.existsSync(folder)) {
    throw new Error('La carpeta a vigilar no existe: ' + folder)
  }

  watcher = chokidar.watch(folder, {
    persistent: true,
    ignoreInitial: true, // no reprocesa lo que ya estaba al arrancar
    depth: 0,
    awaitWriteFinish: {
      stabilityThreshold: 2000, // espera 2s sin cambios = copia terminada
      pollInterval: 200
    }
  })

  watcher.on('add', (filePath) => {
    const ext = path.extname(filePath).toLowerCase()
    if (!SUPPORTED.includes(ext)) return
    Promise.resolve(onFile && onFile(filePath)).catch((err) => {
      console.error('[watcher] error procesando', filePath, err)
      onError && onError(filePath, err)
    })
  })

  watcher.on('error', (err) => {
    console.error('[watcher] error', err)
    onError && onError(null, err)
  })

  return true
}

export function stopWatcher() {
  if (watcher) {
    watcher.close()
    watcher = null
  }
}

export function isWatching() {
  return !!watcher
}

export { SUPPORTED as SUPPORTED_EXTENSIONS }
