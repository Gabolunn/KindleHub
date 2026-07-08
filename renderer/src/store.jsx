import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react'

const AppContext = createContext(null)
export const useApp = () => useContext(AppContext)

let toastSeq = 0

export function AppProvider({ children }) {
  const [settings, setSettings] = useState(null)
  const [tools, setTools] = useState(null)
  const [toasts, setToasts] = useState([])
  const [jobs, setJobs] = useState({})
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

  useEffect(() => {
    reloadSettings()
    recheckTools()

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

    return () => {
      offProgress()
      offLibrary()
    }
  }, [reloadSettings, recheckTools])

  const value = {
    settings,
    setSettings,
    reloadSettings,
    saveSettings,
    tools,
    recheckTools,
    toast,
    toasts,
    dismissToast,
    jobs,
    libraryVersion,
    refreshLibrary: () => setLibraryVersion((v) => v + 1)
  }

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}
