import React, { useState, useCallback } from 'react'
import { useApp } from '@renderer/store.jsx'
import Reader from '@renderer/components/Reader.jsx'
import Inicio from '@renderer/pages/Inicio.jsx'
import Toaster from '@renderer/components/Toaster.jsx'
import BuscarMobile from './BuscarMobile.jsx'
import FichaMobile from './FichaMobile.jsx'

const LANGS = ['es-la', 'es', 'en']
const norm = (t) => (t || '').toLowerCase().replace(/[^a-z0-9]/g, '')

export default function App() {
  const { toast } = useApp()
  const [tab, setTab] = useState('inicio')
  const [ficha, setFicha] = useState(null)   // { manga, chapters }
  const [loadingFicha, setLoadingFicha] = useState(false)
  const [reader, setReader] = useState(null)  // { manga, chapters, startIndex, startPage }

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
        {tab === 'inicio' && <Inicio onOpenManga={openManga} />}
        {tab === 'buscar' && <BuscarMobile onOpenManga={openManga} />}
      </div>

      <nav className="m-tabs">
        <button className={tab === 'inicio' ? 'active' : ''} onClick={() => setTab('inicio')}>
          <span className="m-tab-ico">読</span>Inicio
        </button>
        <button className={tab === 'buscar' ? 'active' : ''} onClick={() => setTab('buscar')}>
          <span className="m-tab-ico">探</span>Buscar
        </button>
      </nav>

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
      <Toaster />
    </div>
  )
}
