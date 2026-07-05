import path from 'path'
import { app } from 'electron'
import { JsonStore } from './store.js'

/**
 * Seguimiento de lectura: series seguidas, progreso (capítulo+página)
 * y capítulos leídos. La identidad de una serie es su título normalizado,
 * porque los ids cambian entre fuentes y aquí las fuentes son invisibles.
 */

let store = null

export const normKey = (t) => (t || '').toLowerCase().replace(/[^a-z0-9]/g, '')

function s() {
  if (!store) {
    store = new JsonStore(path.join(app.getPath('userData'), 'tracking.json'), {
      follows: {},   // key -> { key, title, coverUrl, mangaId, source, addedAt, lastSeenMax, newCount }
      progress: {},  // key -> { key, title, coverUrl, mangaId, source, chapterId, chapterNum, chapterIdx, page, pages, totalChapters, updatedAt }
      read: {},      // key -> { [chapterNum]: true }
      lastCheck: 0
    })
  }
  return store
}

// ---------- seguidas ----------
export function listFollows() {
  return Object.values(s().get('follows')).sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0))
}

export function isFollowed(title) {
  return !!s().get('follows')[normKey(title)]
}

export function follow(manga, lastSeenMax = 0) {
  const key = normKey(manga.title)
  if (!key) return listFollows()
  const follows = { ...s().get('follows') }
  follows[key] = {
    key,
    title: manga.title,
    coverUrl: manga.coverUrl || '',
    mangaId: manga.id,
    source: manga.source,
    addedAt: Date.now(),
    lastSeenMax: lastSeenMax || 0,
    newCount: 0
  }
  s().set({ follows })
  return listFollows()
}

export function unfollow(title) {
  const key = normKey(title)
  const follows = { ...s().get('follows') }
  delete follows[key]
  s().set({ follows })
  return listFollows()
}

export function updateFollow(key, patch) {
  const follows = { ...s().get('follows') }
  if (follows[key]) {
    follows[key] = { ...follows[key], ...patch }
    s().set({ follows })
  }
}

// ---------- progreso ----------
export function listProgress() {
  return Object.values(s().get('progress')).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
}

export function saveProgress(p) {
  const key = normKey(p.title)
  if (!key) return
  const progress = { ...s().get('progress') }
  progress[key] = { ...progress[key], ...p, key, updatedAt: Date.now() }
  s().set({ progress })

  // Si la serie está seguida, leer hasta el capítulo N sube la marca de agua
  // para que "nuevos" cuente desde lo último leído.
  const f = s().get('follows')[key]
  const num = parseFloat(p.chapterNum)
  if (f && !isNaN(num) && num > (f.lastSeenMax || 0)) {
    updateFollow(key, { lastSeenMax: num, newCount: 0 })
  }
}

export function removeProgress(title) {
  const key = normKey(title)
  const progress = { ...s().get('progress') }
  delete progress[key]
  s().set({ progress })
  return listProgress()
}

// ---------- leídos ----------
export function markRead(title, chapterNum) {
  const key = normKey(title)
  if (!key || chapterNum == null) return
  const read = { ...s().get('read') }
  read[key] = { ...(read[key] || {}), [String(chapterNum)]: true }
  s().set({ read })
}

export function readSet(title) {
  return s().get('read')[normKey(title)] || {}
}

// ---------- comprobación de nuevos ----------
export function getLastCheck() {
  return s().get('lastCheck') || 0
}

export function setLastCheck(t) {
  s().set({ lastCheck: t })
}
