import { app, BrowserWindow, shell, session } from 'electron'
import path from 'path'
import fs from 'fs'
import { initSettings, getSettings } from '../services/settings.js'
import { initLibrary } from '../services/library.js'
import { JsonStore } from '../services/store.js'
import { registerIpc, handleWatchedFile } from './ipc.js'
import { startWatcher, stopWatcher } from '../services/watcher.js'

// En el bundle CJS de electron-vite, __dirname está disponible.
let mainWindow = null
let winStore = null
const isDev = !!process.env.ELECTRON_RENDERER_URL

function saveWindowState() {
  if (!mainWindow || mainWindow.isDestroyed() || !winStore) return
  if (mainWindow.isMaximized()) {
    winStore.set({ maximized: true })
  } else {
    const b = mainWindow.getBounds()
    winStore.set({ maximized: false, x: b.x, y: b.y, width: b.width, height: b.height })
  }
}

export function getMainWindow() {
  return mainWindow
}

function createWindow() {
  const iconPath = path.join(__dirname, '../../build/icon.ico')
  winStore = new JsonStore(path.join(app.getPath('userData'), 'window-state.json'), {
    width: 1180, height: 780, x: undefined, y: undefined, maximized: false
  })
  const st = winStore.all()
  mainWindow = new BrowserWindow({
    width: st.width || 1180,
    height: st.height || 780,
    x: st.x,
    y: st.y,
    minWidth: 900,
    minHeight: 620,
    backgroundColor: '#191510',
    title: 'KindleHub',
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    autoHideMenuBar: true,
    frame: false, // barra de título propia, integrada al diseño
    webPreferences: {
      preload: path.join(__dirname, '../preload/preload.js'),
      sandbox: false,
      contextIsolation: true,
      nodeIntegration: false
    }
  })
  if (st.maximized) mainWindow.maximize()
  mainWindow.on('close', saveWindowState)

  // Abrir enlaces externos en el navegador del sistema.
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url)
    return { action: 'deny' }
  })

  if (isDev) {
    mainWindow.loadURL(process.env.ELECTRON_RENDERER_URL)
  } else {
    mainWindow.loadFile(path.join(__dirname, '../renderer/index.html'))
  }
}

function applyProductionCsp() {
  // En desarrollo se omite para no romper el Fast Refresh de React.
  if (isDev) return
  session.defaultSession.webRequest.onHeadersReceived((details, cb) => {
    cb({
      responseHeaders: {
        ...details.responseHeaders,
        'Content-Security-Policy': [
          "default-src 'self'; img-src 'self' https: data:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; script-src 'self'; connect-src 'self' https:"
        ]
      }
    })
  })
}

function autoStartWatcher() {
  const settings = getSettings()
  if (!settings.watchDir) return
  try {
    startWatcher(settings.watchDir, {
      onFile: (filePath) => handleWatchedFile(filePath),
      onError: (filePath, err) => {
        const win = getMainWindow()
        if (win && !win.isDestroyed()) {
          win.webContents.send('watch:event', {
            type: 'error',
            message: `Error con ${filePath ? path.basename(filePath) : 'la carpeta'}: ${err.message}`
          })
        }
      }
    })
  } catch (err) {
    console.error('[watcher] no se pudo iniciar:', err.message)
  }
}

// Una sola instancia: si ya hay una abierta, enfocarla en vez de abrir otra.
const gotTheLock = app.requestSingleInstanceLock()
if (!gotTheLock) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore()
      mainWindow.show()
      mainWindow.focus()
    }
  })

  app.whenReady().then(() => {
    initSettings()
    initLibrary()
    applyProductionCsp()
    registerIpc(getMainWindow)
    createWindow()
    autoStartWatcher()

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow()
    })
  })
}

app.on('window-all-closed', () => {
  stopWatcher()
  if (process.platform !== 'darwin') app.quit()
})

app.on('before-quit', () => {
  stopWatcher()
})
