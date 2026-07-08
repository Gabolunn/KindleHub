import React, { useState, useCallback, useEffect, useRef } from 'react'
import { App as CapApp } from '@capacitor/app'
import { useApp } from '@renderer/store.jsx'
import Reader from '@renderer/components/Reader.jsx'
import Inicio from '@renderer/pages/Inicio.jsx'
import Toaster from '@renderer/components/Toaster.jsx'
import BuscarMobile from './BuscarMobile.jsx'
import FichaMobile from './FichaMobile.jsx'
import ListaMobile from './ListaMobile.jsx'
import PerfilMobile, { applyTheme } from './PerfilMobile.jsx'
import HistorialMobile from './HistorialMobile.jsx'
import LegalMobile from './LegalMobile.jsx'
import WelcomeMobile from './WelcomeMobile.jsx'
import { langsFor } from './api.js'

const norm = (t) => (t || '').toLowerCase().replace(/[^a-z0-9]/g, '')

// Sin cuenta se pueden leer los primeros N capítulos de cada serie.
const FREE_CHAPTERS = 2

export default function App() {
  const { toast } = useApp()
  const [tab, setTab] = useState('inicio')
  const [ficha, setFicha] = useState(null)   // { manga, chapters }
  const [loadingFicha, setLoadingFicha] = useState(false)
  const [reader, setReader] = useState(null)  // { manga, chapters, startIndex, startPage }
  const [lista, setLista] = useState(null)    // { title, items } — página "Ver todos"
  const [hist, setHist] = useState(false)     // página de historial completo
  const [legal, setLegal] = useState(null)    // 'terminos' | 'privacidad' | null
  const [welcome, setWelcome] = useState(false)
  const [authIntent, setAuthIntent] = useState(null) // 'up' | 'in' — desde la bienvenida
  const [account, setAccount] = useState(null)
  const [undo, setUndo] = useState(null)      // { label, fn } — snackbar Deshacer
  const undoTimer = useRef(null)

  // Bienvenida de primer arranque, tema, cuenta y copia de seguridad automática.
  useEffect(() => {
    Promise.all([
      window.api.settings.get(),
      window.api.account?.current().catch(() => null)
    ]).then(([s, u]) => {
      applyTheme(s.theme)
      setAccount(u)
      if (!s.onboarded && !u) setWelcome(true)
      else if (!s.onboarded) window.api.settings.set({ onboarded: true, disclaimerAccepted: true }).catch(() => {})
    }).catch(() => {})
    window.api.backup?.auto?.()
    // El Perfil avisa aquí cuando el usuario inicia/cierra sesión.
    window.__setAccount = setAccount
    return () => { delete window.__setAccount }
  }, [])

  function finishWelcome(intent) {
    setWelcome(false)
    window.api.settings.set({ onboarded: true, disclaimerAccepted: true }).catch(() => {})
    if (intent) { setAuthIntent(intent); setTab('perfil') }
  }

  // Al pasar a segundo plano, sube los cambios pendientes a la nube.
  useEffect(() => {
    const sub = CapApp.addListener('appStateChange', ({ isActive }) => {
      if (!isActive) window.api.account?.flush?.()
    })
    return () => { sub.then((h) => h.remove()).catch(() => {}) }
  }, [])

  // Snackbar global de deshacer (lo usan ficha/perfil vía window.__showUndo).
  useEffect(() => {
    window.__showUndo = (label, fn) => {
      clearTimeout(undoTimer.current)
      setUndo({ label, fn })
      undoTimer.current = setTimeout(() => setUndo(null), 5000)
    }
    return () => { clearTimeout(undoTimer.current); delete window.__showUndo }
  }, [])
  // Botón atrás de Android: cierra lo más "encima" primero; en Inicio minimiza
  // la app (comportamiento estándar Android) en vez de matarla.
  const backRef = useRef({})
  backRef.current = { reader, ficha, lista, hist, legal, welcome, tab }
  useEffect(() => {
    const sub = CapApp.addListener('backButton', () => {
      const s = backRef.current
      if (s.reader) setReader(null)
      else if (s.legal) setLegal(null)
      else if (s.welcome) CapApp.minimizeApp().catch(() => {})
      else if (s.ficha) setFicha(null)
      else if (s.lista) setLista(null)
      else if (s.hist) setHist(false)
      else if (s.tab !== 'inicio') setTab('inicio')
      else CapApp.minimizeApp().catch(() => {})
    })
    return () => { sub.then((h) => h.remove()).catch(() => {}) }
  }, [])

  // Carga capítulos (con fallback multi-fuente) y abre la ficha; si hay
  // reanudación, abre el lector directo en el capítulo/página guardados.
  const openManga = useCallback(async (manga, resume) => {
    setLoadingFicha(true)
    try {
      const LANGS = langsFor((await window.api.settings.get().catch(() => ({}))).lang)
      let chapters = []
      try { chapters = await window.api.manga.chapters(manga.id, { source: manga.source, languages: LANGS }) } catch { chapters = [] }
      let used = manga
      if (!chapters.length) {
        // Fallback multi-fuente: busca por el título y sus títulos alternativos
        // (muchos títulos tienen nombre romanizado en MangaDex y otro en los
        // sitios en español, p. ej. "Na Honjaman Level Up" vs "Solo Leveling").
        const candidates = [manga.title, ...(manga.altTitles || [])].slice(0, 4)
        outer: for (const cand of candidates) {
          let res = []
          try { res = await window.api.manga.search(cand) } catch { res = [] }
          const others = res.filter((r) => !(r.source === manga.source && r.id === manga.id))
          const ordered = [...others.filter((r) => norm(r.title) === norm(cand)), ...others.filter((r) => norm(r.title) !== norm(cand))]
          for (const m of ordered.slice(0, 3)) {
            try {
              const c2 = await window.api.manga.chapters(m.id, { source: m.source, languages: LANGS })
              if (c2.length) { chapters = c2; used = { ...manga, id: m.id, source: m.source, coverUrl: manga.coverUrl || m.coverUrl }; break outer }
            } catch { /* siguiente */ }
          }
        }
      }
      if (!chapters.length) { toast('Este manga no está disponible en español ni en inglés en ninguna fuente.', 'info'); return }
      setFicha({ manga: used, chapters })
      if (resume) {
        const idx = chapters.findIndex((c) => String(c.chapter) === String(resume.chapterNum))
        if (idx >= 0) {
          if (!account && idx >= FREE_CHAPTERS) {
            toast(`Sin cuenta puedes leer los primeros ${FREE_CHAPTERS} capítulos de cada serie. Crea una gratis en Perfil.`, 'info', 6000)
          } else {
            setReader({ manga: used, chapters, startIndex: idx, startPage: resume.page || 0 })
          }
        }
      }
    } catch (err) {
      toast('Error cargando capítulos: ' + err.message, 'error')
    } finally {
      setLoadingFicha(false)
    }
  }, [toast, account]) // eslint-disable-line react-hooks/exhaustive-deps

  const lockToast = () => toast(`Sin cuenta puedes leer los primeros ${FREE_CHAPTERS} capítulos de cada serie. Crea una gratis en Perfil — tardas 10 segundos.`, 'info', 6000)

  const openReader = (chapters, manga, startIndex, startPage = 0) => {
    if (!account && startIndex >= FREE_CHAPTERS) { lockToast(); return }
    setReader({ manga, chapters, startIndex, startPage })
  }

  return (
    <div className="m-shell">
      <div className="m-body">
        {tab === 'inicio' && <Inicio onOpenManga={openManga} onVerTodos={(title, items) => setLista({ title, items })} />}
        {tab === 'buscar' && <BuscarMobile onOpenManga={openManga} />}
        {tab === 'perfil' && <PerfilMobile onOpenManga={openManga} onVerHistorial={() => setHist(true)} onVerLegal={(t) => setLegal(t)} initialAuthMode={authIntent} />}
      </div>

      <nav className="m-tabs">
        <button className={tab === 'inicio' ? 'active' : ''} onClick={() => setTab('inicio')}>
          <span className="m-tab-ico">読</span>Inicio
        </button>
        <button className={tab === 'buscar' ? 'active' : ''} onClick={() => setTab('buscar')}>
          <span className="m-tab-ico">探</span>Buscar
        </button>
        <button className={tab === 'perfil' ? 'active' : ''} onClick={() => setTab('perfil')}>
          <span className="m-tab-ico">私</span>Perfil
        </button>
      </nav>

      {lista && (
        <ListaMobile
          title={lista.title}
          items={lista.items}
          onOpenManga={openManga}
          onClose={() => setLista(null)}
        />
      )}
      {hist && <HistorialMobile onOpenManga={openManga} onClose={() => setHist(false)} />}
      {ficha && (
        <FichaMobile
          manga={ficha.manga}
          chapters={ficha.chapters}
          lockedFrom={account ? null : FREE_CHAPTERS}
          onGoAccount={() => { setFicha(null); setReader(null); setTab('perfil') }}
          onRead={(chs, i, page) => openReader(chs, ficha.manga, i, page)}
          onClose={() => setFicha(null)}
        />
      )}
      {loadingFicha && <div className="m-loading-overlay"><span /></div>}

      {reader && (
        <Reader
          manga={reader.manga}
          chapters={reader.chapters}
          startIndex={reader.startIndex}
          startPage={reader.startPage}
          maxChapterIndex={account ? undefined : FREE_CHAPTERS - 1}
          onLocked={() => { setReader(null); lockToast(); setTab('perfil') }}
          onClose={() => setReader(null)}
        />
      )}
      {legal && <LegalMobile initial={legal} onClose={() => setLegal(null)} />}
      {undo && (
        <div className="m-undo">
          <span>{undo.label}</span>
          <button onClick={async () => {
            clearTimeout(undoTimer.current)
            const fn = undo.fn
            setUndo(null)
            try { await fn() } catch { /* mejor esfuerzo */ }
          }}>Deshacer</button>
        </div>
      )}
      {welcome && (
        <WelcomeMobile
          onCrearCuenta={() => finishWelcome('up')}
          onIniciarSesion={() => finishWelcome('in')}
          onProbar={() => finishWelcome(null)}
          onVerLegal={(t) => setLegal(t)}
        />
      )}
      <Toaster />
    </div>
  )
}
