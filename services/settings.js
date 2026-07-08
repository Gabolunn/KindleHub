import path from 'path'
import fs from 'fs'
import { app } from 'electron'
import { JsonStore } from './store.js'

let store = null

function defaults() {
  const downloads = app.getPath('downloads')
  return {
    downloadDir: path.join(downloads, 'KindleHub'),
    mangaFormat: 'pdf',
    mangaLanguage: 'es-la',
    convertEngine: 'calibre',
    calibrePath: '',
    mangaLayout: 'explorar'
  }
}

export function initSettings() {
  const file = path.join(app.getPath('userData'), 'settings.json')
  store = new JsonStore(file, defaults())
  try {
    fs.mkdirSync(store.get('downloadDir'), { recursive: true })
  } catch {
    /* noop */
  }
  return store
}

export function getSettings() {
  return structuredClone(store.all())
}

export function getSettingsInternal() {
  return structuredClone(store.all())
}

export function setSettings(patch) {
  const next = { ...store.all(), ...patch }
  store.set(next)
  if (next.downloadDir) {
    try {
      fs.mkdirSync(next.downloadDir, { recursive: true })
    } catch {
      /* noop */
    }
  }
  return getSettings()
}
