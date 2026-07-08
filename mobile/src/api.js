import { Preferences } from '@capacitor/preferences'
import { KeepAwake } from '@capacitor-community/keep-awake'
import { ScreenOrientation } from '@capacitor/screen-orientation'
import { getConnector, searchAll, popular, topRated, genreTags, byTag, norm, setAdultContent, clearListCache } from './connectors.js'
import { fetchImageDataUrl, getText } from './net.js'
import * as dl from './downloads.js'
import { exportBackup, importBackup, autoBackup } from './backup.js'
import * as cloud from './cloud.js'
import { mergeTrack } from './sync.js'

// Implementa la MISMA interfaz que window.api del escritorio, para que los
// componentes React (Inicio, Manga, Reader…) funcionen sin cambios. La red va
// por CapacitorHttp y la persistencia por Capacitor Preferences.

// ---------- persistencia de tracking ----------
const TRACK_KEY = 'kh-tracking'
let trackCache = null
async function loadTrack() {
  if (trackCache) return trackCache
  try {
    const { value } = await Preferences.get({ key: TRACK_KEY })
    trackCache = value ? JSON.parse(value) : {}
  } catch { trackCache = {} }
  trackCache.follows ||= {}
  trackCache.progress ||= {}
  trackCache.read ||= {}
  trackCache.history ||= []
  return trackCache
}
async function saveTrack() {
  try { await Preferences.set({ key: TRACK_KEY, value: JSON.stringify(trackCache) }) } catch { /* noop */ }
  schedulePush()
}

// ---------- sincronización con la cuenta ----------
let pushTimer = null
function schedulePush() {
  clearTimeout(pushTimer)
  pushTimer = setTimeout(() => { flushSync().catch(() => {}) }, 4000)
}
async function flushSync() {
  const user = await cloud.currentUser().catch(() => null)
  if (!user || !trackCache) return
  await cloud.pushState({ tracking: trackCache })
}
/** Tras iniciar sesión (o "Sincronizar ahora"): baja, fusiona, guarda y sube. */
async function fullSync() {
  const t = await loadTrack()
  const remote = await cloud.pullState()
  const merged = mergeTrack(t, remote?.data?.tracking || {})
  trackCache = { ...t, ...merged }
  try { await Preferences.set({ key: TRACK_KEY, value: JSON.stringify(trackCache) }) } catch { /* noop */ }
  await cloud.pushState({ tracking: trackCache })
  await applyAdultGate()
}
/** El +18 solo vale con sesión iniciada; sin sesión se apaga solo. */
async function applyAdultGate() {
  const s = await loadSettings()
  const user = await cloud.currentUser().catch(() => null)
  const on = !!(s.adultContent && user)
  setAdultContent(on)
  if (s.adultContent && !user) {
    try { await Preferences.set({ key: SET_KEY, value: JSON.stringify({ ...s, adultContent: false }) }) } catch { /* noop */ }
  }
  clearListCache()
}

// ---------- persistencia de settings ----------
const SET_KEY = 'kh-settings'
const SETTINGS_DEFAULTS = {
  mangaLayout: 'explorar', mangaFormat: 'mobi', dataSaver: false, disclaimerAccepted: false,
  lang: 'es',        // idioma preferido del contenido: 'es' | 'en'
  keepAwake: true,   // mantener la pantalla encendida en el lector
  userName: '',      // nombre local para el Perfil (solo en este dispositivo)
  theme: 'tinta',    // 'tinta' | 'amoled' (negro puro)
  adultContent: false, // +18: solo puede activarse con sesión iniciada
  onboarded: false   // ya pasó por la pantalla de bienvenida
}

/** Orden de idiomas según la preferencia del usuario. */
export function langsFor(lang) {
  return lang === 'en' ? ['en', 'es-la', 'es'] : ['es-la', 'es', 'en']
}
async function loadSettings() {
  try {
    const { value } = await Preferences.get({ key: SET_KEY })
    return { ...SETTINGS_DEFAULTS, ...(value ? JSON.parse(value) : {}) }
  } catch { return { ...SETTINGS_DEFAULTS } }
}

// ---------- caché de páginas del capítulo abierto (streaming) ----------
const pageCache = new Map() // chapterId -> { urls, referer }

const noop = () => {}
const api = {
  platform: 'mobile',

  settings: {
    get: () => loadSettings(),
    set: async (patch) => {
      const cur = await loadSettings()
      const next = { ...cur, ...patch }
      // Candado +18: exige sesión iniciada.
      if (next.adultContent) {
        const user = await cloud.currentUser().catch(() => null)
        if (!user) next.adultContent = false
      }
      await Preferences.set({ key: SET_KEY, value: JSON.stringify(next) })
      if ('adultContent' in patch) { setAdultContent(next.adultContent); clearListCache() }
      return next
    }
  },

  account: {
    current: () => cloud.currentUser().catch(() => null),
    signUp: async (name, email, password) => { const u = await cloud.signUp(name, email, password); await fullSync(); return u },
    signIn: async (email, password) => { const u = await cloud.signIn(email, password); await fullSync(); return u },
    signOut: async () => {
      clearTimeout(pushTimer)
      await flushSync().catch(() => {})
      await cloud.signOut()
      await applyAdultGate()
    },
    syncNow: () => fullSync(),
    // Borra los datos del usuario en la nube y cierra sesión (los datos locales quedan).
    deleteAccount: async () => { await cloud.deleteAccountData(); await applyAdultGate() },
    flush: () => flushSync().catch(() => {})
  },

  system: {
    image: (url, referer) => fetchImageDataUrl(url, referer),
    tools: () => Promise.resolve({}),
    pickFolder: () => Promise.resolve(null),
    pickExe: () => Promise.resolve(null),
    openPath: () => Promise.resolve(true),
    // Sondeo de MangaDex: distingue "sin internet" de "ISP bloquea el DNS".
    probeMangadex: async () => {
      try { await getText('https://api.mangadex.org/ping'); return { ok: true } }
      catch (err) { return { ok: false, error: err.message } }
    }
  },

  manga: {
    sources: () => Promise.resolve([{ id: 'mangadex', name: 'MangaDex', primary: true, hasLanguages: true }]),
    search: (query) => searchAll(query),
    searchAll: (query) => searchAll(query),
    popular: () => popular(),
    topRated: () => topRated(),
    tags: () => genreTags(),
    byTag: (tagId) => byTag(tagId),
    stats: (mangaId, source) => source === 'mangadex' ? getConnector('mangadex').stats(mangaId).catch(() => null) : Promise.resolve(null),
    chapters: (mangaId, opts = {}) => getConnector(opts.source).chapters(mangaId, { languages: opts.languages }),
    pages: async (payload) => {
      // Primero lo descargado (funciona sin conexión).
      const local = await dl.localPages(payload.chapterId).catch(() => null)
      if (local) return { count: local }
      const conn = getConnector(payload.source)
      const { urls, referer } = await conn.pages(payload)
      pageCache.set(payload.chapterId, { urls, referer })
      if (pageCache.size > 30) pageCache.delete(pageCache.keys().next().value)
      return { count: urls.length }
    },
    page: async (chapterId, index) => {
      if (await dl.isDownloaded(chapterId).catch(() => false)) return dl.localPage(chapterId, index)
      const entry = pageCache.get(chapterId)
      if (!entry) throw new Error('El capítulo aún no está abierto.')
      return fetchImageDataUrl(entry.urls[index], entry.referer)
    },
    download: () => Promise.reject(new Error('Usa el botón de descarga de cada capítulo.'))
  },

  downloads: {
    isDownloaded: (chapterId) => dl.isDownloaded(chapterId),
    download: (manga, ch, onProgress) => dl.downloadChapter(manga, ch, onProgress),
    remove: (chapterId) => dl.removeChapter(chapterId),
    list: () => dl.listDownloads()
  },

  backup: {
    export: () => exportBackup(),
    import: (jsonText) => importBackup(jsonText),
    auto: () => autoBackup()
  },

  track: {
    follows: async () => {
      const t = await loadTrack()
      return Object.values(t.follows).sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0))
    },
    isFollowed: async (title) => { const t = await loadTrack(); return !!t.follows[norm(title)] },
    follow: async (manga, lastSeenMax = 0) => {
      const t = await loadTrack()
      const key = norm(manga.title)
      if (key) {
        t.follows[key] = { key, title: manga.title, coverUrl: manga.coverUrl || '', mangaId: manga.id, source: manga.source, addedAt: Date.now(), lastSeenMax: lastSeenMax || 0, newCount: 0 }
        await saveTrack()
      }
      return Object.values(t.follows)
    },
    unfollow: async (title) => { const t = await loadTrack(); delete t.follows[norm(title)]; await saveTrack(); return Object.values(t.follows) },
    progress: async () => { const t = await loadTrack(); return Object.values(t.progress).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)) },
    saveProgress: async (p) => {
      const t = await loadTrack()
      const key = norm(p.title)
      if (!key) return
      t.progress[key] = { ...t.progress[key], ...p, key, updatedAt: Date.now() }
      const f = t.follows[key]
      const num = parseFloat(p.chapterNum)
      if (f && !isNaN(num) && num > (f.lastSeenMax || 0)) { f.lastSeenMax = num; f.newCount = 0 }
      // Historial: una entrada por serie+capítulo, la más reciente primero.
      t.history = (t.history || []).filter((h) => !(h.key === key && String(h.chapterNum) === String(p.chapterNum)))
      t.history.unshift({ key, title: p.title, coverUrl: p.coverUrl || '', mangaId: p.mangaId, source: p.source, chapterNum: p.chapterNum, page: p.page || 0, at: Date.now() })
      if (t.history.length > 200) t.history.length = 200
      await saveTrack()
    },
    history: async () => { const t = await loadTrack(); return t.history || [] },
    removeProgress: async (title) => { const t = await loadTrack(); delete t.progress[norm(title)]; await saveTrack(); return Object.values(t.progress) },
    markRead: async (title, chapterNum) => {
      const t = await loadTrack()
      const key = norm(title)
      if (!key || chapterNum == null) return
      t.read[key] = { ...(t.read[key] || {}), [String(chapterNum)]: true }
      await saveTrack()
    },
    // Marca varios capítulos de golpe; devuelve el estado anterior (para Deshacer).
    markReadMany: async (title, chapterNums) => {
      const t = await loadTrack()
      const key = norm(title)
      if (!key) return {}
      const prev = { ...(t.read[key] || {}) }
      t.read[key] = { ...prev }
      for (const n of chapterNums) t.read[key][String(n)] = true
      await saveTrack()
      return prev
    },
    markUnread: async (title, chapterNum) => {
      const t = await loadTrack()
      const key = norm(title)
      if (!key || !t.read[key]) return
      delete t.read[key][String(chapterNum)]
      await saveTrack()
    },
    restoreRead: async (title, map) => {
      const t = await loadTrack()
      const key = norm(title)
      if (!key) return
      t.read[key] = map || {}
      await saveTrack()
    },
    readSet: async (title) => { const t = await loadTrack(); return t.read[norm(title)] || {} },
    checkNew: async () => {
      const t = await loadTrack()
      let totalNew = 0
      for (const f of Object.values(t.follows)) {
        try {
          let chs = []
          try { chs = await getConnector(f.source).chapters(f.mangaId, { languages: ['es-la', 'es', 'en'] }) } catch { chs = [] }
          if (!chs.length) {
            for (const id of ['mangadex', 'inmanga', 'mangamx']) {
              try {
                const res = await getConnector(id).search(f.title)
                const m = res.find((r) => norm(r.title) === norm(f.title))
                if (!m) continue
                const c2 = await getConnector(id).chapters(m.id, { languages: ['es-la', 'es', 'en'] })
                if (c2.length) { chs = c2; f.mangaId = m.id; f.source = id; break }
              } catch { /* siguiente */ }
            }
          }
          const nc = chs.filter((c) => (parseFloat(c.chapter) || 0) > (f.lastSeenMax || 0)).length
          f.newCount = nc
          totalNew += nc
        } catch { /* siguiente */ }
      }
      await saveTrack()
      return { follows: Object.values(t.follows), totalNew }
    }
  },

  // Stubs de funciones de escritorio no aplicables en móvil.
  library: { list: () => Promise.resolve([]), remove: noop, openFolder: noop, openFile: noop, convert: noop, send: () => Promise.reject(new Error('No disponible en móvil.')) },
  usb: { list: () => Promise.resolve([]), copy: () => Promise.reject(new Error('No disponible en móvil.')) },
  preview: { item: noop },
  reader: {
    open: noop,
    // Mantiene la pantalla encendida mientras el lector está abierto (opt-out en Perfil).
    keepAwake: async (on) => {
      try {
        if (on) {
          const s = await loadSettings()
          if (!s.keepAwake) return
          await KeepAwake.keepAwake()
        } else {
          await KeepAwake.allowSleep()
        }
      } catch { /* plugin no disponible */ }
    },
    // Bloqueo de orientación dentro del lector: 'auto' | 'portrait' | 'landscape'.
    lockOrientation: async (mode) => {
      try {
        if (mode === 'portrait' || mode === 'landscape') await ScreenOrientation.lock({ orientation: mode })
        else await ScreenOrientation.unlock()
      } catch { /* no disponible */ }
    }
  },
  email: { test: () => Promise.reject(new Error('No disponible en móvil.')) },
  watch: { start: noop, stop: noop, status: () => Promise.resolve({ watching: false, folder: '' }) },
  win: { minimize: noop, maximize: noop, close: noop },
  on: () => () => {}
}

// Al arrancar: aplica el candado +18 según sesión y ajustes guardados.
applyAdultGate().catch(() => {})

export default api
