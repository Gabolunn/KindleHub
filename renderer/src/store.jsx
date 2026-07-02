import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react'

const AppContext = createContext(null)
export const useApp = () => useContext(AppContext)

let toastSeq = 0

export function AppProvider({ children }) {
  const [settings, setSettings] = useState(null)
  const [tools, setTools] = useState(null) // { calibre, kcc, previewer }
  const [usbDrives, setUsbDrives] = useState([])
  const [toasts, setToasts] = useState([])
  const [jobs, setJobs] = useState({}) // progreso por id
  const [libraryVersion, setLibraryVersion] = useState(0)
  const timers = useRef({})

  const toast = useCallback((message, type = 'info', timeout = 4500) => {
    const id = ++toastSeq
    setToasts((t) => [...t, { id, message, type }])
    timers.current[id] = setTimeout(() => {
      setToasts((t) => t.filter((x) => x.id !== id))
    }, timeout)
  }, [])

  const dismissToast = useCallback((id) => {
    setToasts((t) => t.filter((x) => x.id !== id))
  }, [])

  const reloadSettings = useCallback(async () => {
    const s = await window.api.settings.get()
    setSettings(s)
    return s
  }, [])

  const saveSettings = useCallback(async (patch) => {
    const s = await window.api.settings.set(patch)
    setSettings(s)
    return s
  }, [])

  const recheckTools = useCallback(async () => {
    const t = await window.api.system.tools()
    setTools(t)
    return t
  }, [])

  const refreshUsb = useCallback(async () => {
    const d = await window.api.usb.list()
    setUsbDrives(d)
    return d
  }, [])

  // Carga inicial + suscripción a eventos del proceso principal.
  useEffect(() => {
    reloadSettings()
    recheckTools()
    refreshUsb()

    const offProgress = window.api.on('progress', (p) => {
      setJobs((prev) => {
        const next = { ...prev, [p.id]: { ...prev[p.id], ...p } }
        if (p.done) {
          setTimeout(() => {
            setJobs((cur) => {
              const c = { ...cur }
              delete c[p.id]
              return c
            })
          }, 2500)
        }
        return next
      })
    })

    const offLibrary = window.api.on('library:changed', () => setLibraryVersion((v) => v + 1))
    const offWatch = window.api.on('watch:event', (ev) => toast(ev.message, ev.type || 'info', 6000))

    // Sondeo ligero para detectar el Kindle al conectarlo/desconectarlo,
    // con aviso en las transiciones (0→1 conectado, 1→0 desconectado).
    const usbInterval = setInterval(() => {
      window.api.usb.list().then((d) => {
        setUsbDrives((prev) => {
          if (prev.length === 0 && d.length > 0) toast(`Kindle conectado (${d[0].label}). Ya puedes copiar por USB.`, 'success', 6000)
          else if (prev.length > 0 && d.length === 0) toast('Kindle desconectado.', 'info')
          return d
        })
      }).catch(() => {})
    }, 6000)

    return () => {
      offProgress()
      offLibrary()
      offWatch()
      clearInterval(usbInterval)
    }
  }, [reloadSettings, recheckTools, refreshUsb, toast])

  const value = {
    settings,
    setSettings,
    reloadSettings,
    saveSettings,
    tools,
    recheckTools,
    usbDrives,
    refreshUsb,
    toast,
    toasts,
    dismissToast,
    jobs,
    libraryVersion,
    refreshLibrary: () => setLibraryVersion((v) => v + 1)
  }

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}
