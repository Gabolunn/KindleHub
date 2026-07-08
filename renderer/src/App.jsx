import React, { useState } from 'react'
import { useApp } from './store.jsx'
import Toaster from './components/Toaster.jsx'
import DownloadsTray from './components/DownloadsTray.jsx'
import Inicio from './pages/Inicio.jsx'
import Manga from './pages/Manga.jsx'
import Biblioteca from './pages/Biblioteca.jsx'
import Configuracion from './pages/Configuracion.jsx'

const NAV = [
  { key: 'inicio', label: 'Inicio' },
  { key: 'manga', label: 'Manga' },
  { key: 'biblioteca', label: 'Biblioteca' },
  { key: 'ajustes', label: 'Ajustes' }
]

export default function App() {
  const [page, setPage] = useState('inicio')
  const [openReq, setOpenReq] = useState(null)
  const { settings } = useApp()

  function openManga(manga, resume) {
    setOpenReq({ manga, resume, t: Date.now() })
    setPage('manga')
  }

  const hideTray = page === 'manga' && (settings?.mangaLayout || 'explorar') === 'galeria'

  return (
    <div className="shell">
      <div className="titlebar">
        <span className="tb-mark">K</span>
        <span className="tb-title">KindleHub</span>
        <span className="tb-drag" />
        <div className="tb-controls">
          <button className="tb-btn" title="Minimizar" onClick={() => window.api.win.minimize()}>─</button>
          <button className="tb-btn" title="Maximizar" onClick={() => window.api.win.maximize()}>□</button>
          <button className="tb-btn tb-close" title="Cerrar" onClick={() => window.api.win.close()}>✕</button>
        </div>
      </div>
    <div className="app">
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-mark">K</span>
          <div>
            <div className="brand-name">KindleHub</div>
            <div className="brand-sub">Busca y descarga manga</div>
          </div>
        </div>

        <nav className="nav">
          {NAV.map((n) => (
            <button
              key={n.key}
              className={`nav-item ${page === n.key ? 'active' : ''}`}
              onClick={() => setPage(n.key)}
            >
              {n.label}
            </button>
          ))}
        </nav>

        <div className="sidebar-footer">
          <div className="ready-badge" title="Conversión a PDF integrada; Calibre opcional para MOBI">
            ✓ PDF integrado · Calibre opcional
          </div>
        </div>
      </aside>

      <main className="content">
        {page === 'inicio' && <Inicio onOpenManga={openManga} />}
        {page === 'manga' && <Manga openRequest={openReq} />}
        {page === 'biblioteca' && <Biblioteca />}
        {page === 'ajustes' && <Configuracion />}
      </main>

      {!hideTray && <DownloadsTray />}
      <Toaster />
    </div>
    </div>
  )
}
