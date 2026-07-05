import { contextBridge, ipcRenderer } from 'electron'

// Canales por los que el proceso principal envía eventos al renderer.
const EVENT_CHANNELS = ['progress', 'library:changed', 'watch:event', 'toast']

const api = {
  win: {
    minimize: () => ipcRenderer.invoke('win:minimize'),
    maximize: () => ipcRenderer.invoke('win:maximize'),
    close: () => ipcRenderer.invoke('win:close')
  },
  settings: {
    get: () => ipcRenderer.invoke('settings:get'),
    set: (patch) => ipcRenderer.invoke('settings:set', patch)
  },
  system: {
    pickFolder: () => ipcRenderer.invoke('dialog:pickFolder'),
    pickExe: () => ipcRenderer.invoke('dialog:pickExe'),
    openPath: (p) => ipcRenderer.invoke('dialog:openPath', p),
    tools: () => ipcRenderer.invoke('system:tools'),
    image: (url) => ipcRenderer.invoke('image:get', url)
  },
  manga: {
    sources: () => ipcRenderer.invoke('manga:sources'),
    search: (query, source) => ipcRenderer.invoke('manga:search', query, source),
    searchAll: (query) => ipcRenderer.invoke('manga:searchAll', query),
    chapters: (mangaId, opts) => ipcRenderer.invoke('manga:chapters', mangaId, opts),
    download: (payload) => ipcRenderer.invoke('manga:download', payload),
    pages: (payload) => ipcRenderer.invoke('manga:pages', payload),
    page: (chapterId, index) => ipcRenderer.invoke('manga:page', chapterId, index),
    popular: () => ipcRenderer.invoke('manga:popular')
  },
  track: {
    follows: () => ipcRenderer.invoke('track:follows'),
    isFollowed: (title) => ipcRenderer.invoke('track:isFollowed', title),
    follow: (manga, lastSeenMax) => ipcRenderer.invoke('track:follow', manga, lastSeenMax),
    unfollow: (title) => ipcRenderer.invoke('track:unfollow', title),
    progress: () => ipcRenderer.invoke('track:progress'),
    saveProgress: (p) => ipcRenderer.invoke('track:saveProgress', p),
    removeProgress: (title) => ipcRenderer.invoke('track:removeProgress', title),
    markRead: (title, chapterNum) => ipcRenderer.invoke('track:markRead', title, chapterNum),
    readSet: (title) => ipcRenderer.invoke('track:readSet', title),
    checkNew: () => ipcRenderer.invoke('track:checkNew')
  },
  books: {
    searchGutenberg: (query) => ipcRenderer.invoke('books:searchGutenberg', query),
    searchOpenLibrary: (query) => ipcRenderer.invoke('books:searchOpenLibrary', query),
    searchStandardEbooks: (query) => ipcRenderer.invoke('books:searchStandardEbooks', query),
    download: (payload) => ipcRenderer.invoke('books:download', payload)
  },
  library: {
    list: () => ipcRenderer.invoke('library:list'),
    remove: (id, opts) => ipcRenderer.invoke('library:remove', id, opts),
    openFolder: (id) => ipcRenderer.invoke('library:openFolder', id),
    openFile: (id) => ipcRenderer.invoke('library:openFile', id),
    convert: (id, format) => ipcRenderer.invoke('library:convert', id, format),
    send: (id) => ipcRenderer.invoke('library:send', id)
  },
  usb: {
    list: () => ipcRenderer.invoke('usb:list'),
    copy: (id, driveRoot) => ipcRenderer.invoke('usb:copy', id, driveRoot)
  },
  preview: {
    item: (id) => ipcRenderer.invoke('preview:item', id)
  },
  reader: {
    open: (id) => ipcRenderer.invoke('reader:open', id)
  },
  email: {
    test: (smtp) => ipcRenderer.invoke('email:test', smtp)
  },
  watch: {
    start: () => ipcRenderer.invoke('watch:start'),
    stop: () => ipcRenderer.invoke('watch:stop'),
    status: () => ipcRenderer.invoke('watch:status')
  },
  /** Suscripción a eventos del proceso principal. Devuelve función para cancelar. */
  on: (channel, callback) => {
    if (!EVENT_CHANNELS.includes(channel)) return () => {}
    const listener = (_event, payload) => callback(payload)
    ipcRenderer.on(channel, listener)
    return () => ipcRenderer.removeListener(channel, listener)
  }
}

contextBridge.exposeInMainWorld('api', api)
