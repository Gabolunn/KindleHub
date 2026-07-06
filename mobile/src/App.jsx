import React, { useState, useCallback, useEffect, useRef } from 'react'
import { App as CapApp } from '@capacitor/app'
import { useApp } from '@renderer/store.jsx'
import Reader from '@renderer/components/Reader.jsx'
import Inicio from '@renderer/pages/Inicio.jsx'
import Toaster from '@renderer/components/Toaster.jsx'
import BuscarMobile from './BuscarMobile.jsx'
import FichaMobile from './FichaMobile.jsx'
import ListaMobile from './ListaMobile.jsx'
import AboutMobile, { Disclaimer } from './AboutMobile.jsx'

const LANGS = ['es-la', 'es', 'en']
const norm = (t) => (t || '').toLowerCase().replace(/[^a-z0-9]/g, '')

export default function App() {
  const { toast } = useApp()
  const [tab, setTab] = useState('inicio')
  const [ficha, setFicha] = useState(null)   // { manga, chapters }
  const [loadingFicha, setLoadingFicha] = useState(false)
  const [reader, setReader] = useState(null)  // { manga, chapters, startIndex, startPage }
  const [lista, setLista] = useState(null)    // { title, items } — página "Ver todos"
  const [disclaimer, setDisclaimer] = useState(false)

  // Aviso de primer arranque (una vez, persistido en settings).
  useEffect(() => {
    window.api.settings.get().then((s) => { if (!s.disclaimerAccepted) setDisclaimer(true) }).catch(() => {})
  }, [])
  const acceptDisclaimer = () => {
    setDisclaimer(false)
    window.api.settings.set({ disclaimerAccepted: true }).catch(() => {})
  }

  // Botón atrás de Android: cierra lo más "encima" primero; en Inicio minimiza
  // la app (comportamiento estándar Android) en vez de matarla.
  const backRef = useRef({})
  backRef.current = { reader, ficha, lista, tab }
  useEffect(() => {
    const sub = CapApp.addListener('backButton', () => {
      const s = backRef.current
      if (s.reader) setReader(null)
      else if (s.ficha) setFicha(null)
      else if (s.lista) setLista(null)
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
      let chapters = []
      try { chapters = await window.api.manga.chapters(manga.id, { source: manga.source, languages: LANGS }) } catch { chapters = [] }
      let used = manga
      if (!chapters.length) {
        for (const src of ['mangadex', 'inmanga', 'mangamx'].filter((s) => s !== manga.source)) {
          try {
            const res = await window.api.manga.search(manga.title, src)
            const m = res.find((r) => norm(r.title) === norm(manga.title)) || res[0]
            if (!m) continue
            const c2 = await window.api.manga.chapters(m.id, { source: src, languages: LANGS })
            if (c2.length) { chapters = c2; used = { ...manga, id: m.id, source: src, coverUrl: manga.coverUrl || m.coverUrl }; break }
          } catch { /* siguiente */ }
        }
      }
      if (!chapters.length) { toast('No se encontraron capítulos en ninguna fuente.', 'info'); return }
      setFicha({ manga: used, chapters })
      if (resume) {
        const idx = chapters.findIndex((c) => String(c.chapter) === String(resume.chapterNum))
        if (idx >= 0) setReader({ manga: used, chapters, startIndex: idx, startPage: resume.page || 0 })
      }
    } catch (err) {
      toast('Error cargando capítulos: ' + err.message, 'error')
    } finally {
      setLoadingFicha(false)
    }
  }, [toast])

  const openReader = (chapters, manga, startIndex, startPage = 0) => setReader({ manga, chapters, startIndex, startPage })

  return (
    <div className="m-shell">
      <div className="m-body">
        {tab === 'inicio' && <Inicio onOpenManga={openManga} onVerTodos={(title, items) => setLista({ title, items })} />}
        {tab === 'buscar' && <BuscarMobile onOpenManga={openManga} />}
        {tab === 'mas' && <AboutMobile />}
      </div>

      <nav className="m-tabs">
        <button className={tab === 'inicio' ? 'active' : ''} onClick={() => setTab('inicio')}>
          <span className="m-tab-ico">読</span>Inicio
        </button>
        <button className={tab === 'buscar' ? 'active' : ''} onClick={() => setTab('buscar')}>
          <span className="m-tab-ico">探</span>Buscar
        </button>
        <button className={tab === 'mas' ? 'active' : ''} onClick={() => setTab('mas')}>
          <span className="m-tab-ico">墨</span>Más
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
      {ficha && (
        <FichaMobile
          manga={ficha.manga}
          chapters={ficha.chapters}
          onRead={(i, page) => openReader(ficha.chapters, ficha.manga, i, page)}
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
          onClose={() => setReader(null)}
        />
      )}
      {disclaimer && <Disclaimer onAccept={acceptDisclaimer} />}
      <Toaster />
    </div>
  )
}
