import path from 'path'
import fs from 'fs'
import { app, safeStorage } from 'electron'
import { JsonStore } from './store.js'

let store = null

function defaults() {
  const downloads = app.getPath('downloads')
  return {
    kindleEmail: '',
    downloadDir: path.join(downloads, 'KindleHub'),
    watchDir: '',
    autoSendWatch: false,
    autoConvertWatch: true,
    // Formato preferido para enviar al Kindle. EPUB es aceptado por
    // "Enviar a Kindle" moderno (por email).
    kindleFormat: 'epub',
    // Formato nativo para manga (sideload por USB). MOBI = máxima compatibilidad.
    mangaFormat: 'mobi',
    mangaLanguage: 'es-la',
    // Motor de conversión de manga: 'auto' (KCC si está, si no Calibre), 'kcc', 'calibre'.
    convertEngine: 'auto',
    // Perfil de dispositivo para Kindle Comic Converter (define tamaño/imagen).
    kindleProfile: 'KPW34',
    // Rutas manuales opcionales a las herramientas externas.
    calibrePath: '',
    kccPath: '',
    previewerPath: '',
    // Copia por USB: subcarpeta dentro de \documents del Kindle ('' = raíz).
    usbSubfolder: '',
    // Disposición de la pantalla de Manga: 'explorar' (lista+ficha) | 'galeria' (grid+cola).
    mangaLayout: 'explorar',
    smtp: {
      host: '',
      port: 587,
      secure: false,
      user: '',
      // La contraseña se guarda cifrada (ver passwordEnc). Nunca en claro.
      passwordEnc: '',
      from: ''
    }
  }
}

export function initSettings() {
  const file = path.join(app.getPath('userData'), 'settings.json')
  store = new JsonStore(file, defaults())
  // Garantiza que la carpeta de descargas exista.
  try {
    fs.mkdirSync(store.get('downloadDir'), { recursive: true })
  } catch {
    /* noop */
  }
  return store
}

/** Devuelve settings sin exponer la contraseña cifrada al renderer. */
export function getSettings() {
  const data = structuredClone(store.all())
  data.smtp.hasPassword = !!data.smtp.passwordEnc
  delete data.smtp.passwordEnc
  return data
}

/** Settings completos para uso interno (incluye contraseña descifrada). */
export function getSettingsInternal() {
  const data = structuredClone(store.all())
  data.smtp.password = decryptPassword(data.smtp.passwordEnc)
  return data
}

export function setSettings(patch) {
  const current = store.all()
  const next = { ...current, ...patch }

  // Manejo especial de SMTP para preservar/actualizar la contraseña cifrada.
  if (patch.smtp) {
    const smtp = { ...current.smtp, ...patch.smtp }
    if (patch.smtp.password !== undefined) {
      smtp.passwordEnc = patch.smtp.password ? encryptPassword(patch.smtp.password) : ''
    }
    delete smtp.password
    next.smtp = smtp
  }

  store.set(next)

  // Asegura que las carpetas configuradas existan.
  for (const dir of [next.downloadDir]) {
    if (dir) {
      try {
        fs.mkdirSync(dir, { recursive: true })
      } catch {
        /* noop */
      }
    }
  }

  return getSettings()
}

function encryptPassword(plain) {
  try {
    if (safeStorage.isEncryptionAvailable()) {
      return safeStorage.encryptString(plain).toString('base64')
    }
  } catch (err) {
    console.error('[settings] cifrado no disponible:', err)
  }
  // Fallback: marca para indicar que no está cifrado (mejor que perder el dato).
  return 'plain:' + Buffer.from(plain, 'utf-8').toString('base64')
}

function decryptPassword(enc) {
  if (!enc) return ''
  try {
    if (enc.startsWith('plain:')) {
      return Buffer.from(enc.slice(6), 'base64').toString('utf-8')
    }
    if (safeStorage.isEncryptionAvailable()) {
      return safeStorage.decryptString(Buffer.from(enc, 'base64'))
    }
  } catch (err) {
    console.error('[settings] descifrado falló:', err)
  }
  return ''
}
