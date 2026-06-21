import fs from 'fs'
import path from 'path'

// Formatos que un Kindle puede leer por USB (sideload). EPUB NO se incluye:
// solo funciona vía "Enviar a Kindle" (conversión en la nube), no por cable.
export const USB_NATIVE = ['.mobi', '.azw3', '.azw', '.kfx', '.prc', '.pdf', '.txt']

export function isUsbNative(filePath) {
  return USB_NATIVE.includes(path.extname(filePath).toLowerCase())
}

/**
 * Detecta unidades que parecen un Kindle conectado por USB.
 * Heurística: una carpeta "documents" en la raíz (y normalmente "system").
 */
export function detectKindleDrives() {
  const drives = []

  if (process.platform === 'win32') {
    for (let code = 68; code <= 90; code++) {
      // D: en adelante (la C: del sistema se ignora)
      const letter = String.fromCharCode(code)
      const root = `${letter}:\\`
      collectIfKindle(root, letter + ':', drives)
    }
  } else if (process.platform === 'darwin') {
    const volumes = '/Volumes'
    try {
      for (const name of fs.readdirSync(volumes)) {
        collectIfKindle(path.join(volumes, name), name, drives)
      }
    } catch {
      /* noop */
    }
  } else {
    // Linux: puntos de montaje habituales.
    for (const base of ['/media', '/run/media', '/mnt']) {
      try {
        for (const name of fs.readdirSync(base)) {
          const p = path.join(base, name)
          if (fs.statSync(p).isDirectory()) {
            // Puede haber otro nivel (/run/media/usuario/Kindle)
            collectIfKindle(p, name, drives)
            try {
              for (const sub of fs.readdirSync(p)) collectIfKindle(path.join(p, sub), sub, drives)
            } catch {
              /* noop */
            }
          }
        }
      } catch {
        /* noop */
      }
    }
  }

  return drives
}

function collectIfKindle(root, label, out) {
  try {
    const documents = path.join(root, 'documents')
    if (fs.existsSync(documents) && fs.statSync(documents).isDirectory()) {
      let freeBytes = 0
      let totalBytes = 0
      try {
        const st = fs.statfsSync(root)
        freeBytes = st.bavail * st.bsize
        totalBytes = st.blocks * st.bsize
      } catch {
        /* statfs no disponible */
      }
      out.push({
        root,
        documents,
        label,
        freeBytes,
        totalBytes,
        isKindle: fs.existsSync(path.join(root, 'system'))
      })
    }
  } catch {
    /* noop */
  }
}

/**
 * Copia un archivo a la carpeta documents del Kindle.
 * @returns {Promise<string>} ruta de destino
 */
export function copyToKindle(filePath, drive, { subfolder = '' } = {}) {
  if (!fs.existsSync(filePath)) throw new Error('El archivo no existe: ' + filePath)
  const documents = drive.documents || path.join(drive.root, 'documents')
  const target = subfolder ? path.join(documents, subfolder) : documents
  fs.mkdirSync(target, { recursive: true })
  const dest = path.join(target, path.basename(filePath))
  fs.copyFileSync(filePath, dest)
  return dest
}
