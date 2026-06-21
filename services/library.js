import path from 'path'
import fs from 'fs'
import { app } from 'electron'
import { JsonStore } from './store.js'

let store = null

export function initLibrary() {
  const file = path.join(app.getPath('userData'), 'library.json')
  store = new JsonStore(file, { items: [] })
  return store
}

function genId() {
  return 'it_' + Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36)
}

export function listItems() {
  // Más recientes primero.
  return [...store.get('items')].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
}

export function getItem(id) {
  return store.get('items').find((i) => i.id === id) || null
}

/**
 * Crea o actualiza un item de biblioteca.
 * estado: 'descargado' | 'convertido' | 'enviado' | 'error'
 */
export function addItem(item) {
  const items = store.get('items')
  const now = Date.now()
  const record = {
    id: item.id || genId(),
    type: item.type || 'libro', // 'manga' | 'libro'
    title: item.title || 'Sin título',
    author: item.author || '',
    source: item.source || '',
    format: item.format || '',
    filePath: item.filePath || '',
    kindlePath: item.kindlePath || '',
    coverUrl: item.coverUrl || '',
    status: item.status || 'descargado',
    error: item.error || '',
    createdAt: item.createdAt || now,
    updatedAt: now,
    sentAt: item.sentAt || null
  }
  items.push(record)
  store.set({ items })
  return record
}

export function updateItem(id, patch) {
  const items = store.get('items')
  const idx = items.findIndex((i) => i.id === id)
  if (idx === -1) return null
  items[idx] = { ...items[idx], ...patch, updatedAt: Date.now() }
  store.set({ items })
  return items[idx]
}

export function removeItem(id, { deleteFiles = false } = {}) {
  const items = store.get('items')
  const item = items.find((i) => i.id === id)
  if (item && deleteFiles) {
    for (const p of [item.filePath, item.kindlePath]) {
      try {
        if (p && fs.existsSync(p)) fs.unlinkSync(p)
      } catch (err) {
        console.error('[library] no se pudo borrar archivo', p, err)
      }
    }
  }
  store.set({ items: items.filter((i) => i.id !== id) })
  return true
}
