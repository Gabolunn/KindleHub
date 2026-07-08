import { contextBridge, ipcRenderer } from 'electron'

const EVENT_CHANNELS = ['progress', 'library:changed', 'toast']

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
  library: {
    list: () => ipcRenderer.invoke('library:list'),
    remove: (id, opts) => ipcRenderer.invoke('library:remove', id, opts),
    openFolder: (id) => ipcRenderer.invoke('library:openFolder', id),
    openFile: (id) => ipcRenderer.invoke('library:openFile', id)
  },
  reader: {
    open: (id) => ipcRenderer.invoke('reader:open', id)
  },
  on: (channel, callback) => {
    if (!EVENT_CHANNELS.includes(channel)) return () => {}
    const listener = (_event, payload) => callback(payload)
    ipcRenderer.on(channel, listener)
    return () => ipcRenderer.removeListener(channel, listener)
  }
}

contextBridge.exposeInMainWorld('api', api)
