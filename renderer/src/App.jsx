import React, { useState } from 'react'
import { useApp } from './store.jsx'
import Toaster from './components/Toaster.jsx'
import DownloadsTray from './components/DownloadsTray.jsx'
import Inicio from './pages/Inicio.jsx'
import Manga from './pages/Manga.jsx'
import Biblioteca from './pages/Biblioteca.jsx'
import Configuracion from './pages/Configuracion.jsx'

const I = { width: 17, height: 17, viewBox: '0 0 18 18', fill: 'none', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round', strokeLinejoin: 'round' }
const NAV = [
  { key: 'inicio', label: 'Inicio', icon: null },
  { key: 'manga', label: 'Manga', icon: null },
  { key: 'biblioteca', label: 'Biblioteca', icon: null },
  { key: 'ajustes', label: 'Ajustes', icon: null }
]

export default function App() {
  const [page, setPage] = useState('inicio')
  const [openReq, setOpenReq] = useState(null)
  const { tools, usbDrives, settings } = useApp()

  // Abrir un manga (desde Inicio) en la página Manga, con reanudación opcional.
  function openManga(manga, resume) {
    setOpenReq({ manga, resume, t: Date.now() })
    setPage('manga')
  }
  const kindleConnected = usbDrives && usbDrives.length > 0
  // En la Galería de Manga la cola ya se ve en el panel lateral.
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
            <div className="brand-sub">Tu Kindle, todo en uno</div>
          </div>
        </div>

        <nav className="nav">
          {NAV.map((n) => (
            <button
              key={n.key}
              className={`nav-item ${page === n.key ? 'active' : ''}`}
              onClick={() => setPage(n.key)}
            >
              <span className="nav-icon">{n.icon}</span>
              {n.label}
            </button>
          ))}
        </nav>

        <div className="sidebar-footer">
          <div className="ready-badge" title="El manga se convierte a PDF dentro de la app, sin instalar nada">
            ✓ Listo para usar · PDF integrado
          </div>
          <div className="tools-label">Mejoras opcionales</div>
          <ToolDot label="Calibre" ok={tools?.calibre?.available} />
          <ToolDot label="KCC" ok={tools?.kcc?.available} />
          <ToolDot label="Previewer" ok={tools?.previewer?.available} />
          <div className={`kindle-usb ${kindleConnected ? 'on' : 'off'}`}>
            {kindleConnected ? `Kindle conectado (${usbDrives[0].label})` : 'Kindle no conectado'}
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

function ToolDot({ label, ok }) {
  const state = ok === undefined ? 'unknown' : ok ? 'ok' : 'bad'
  const title = ok === undefined ? 'Comprobando…' : ok ? 'Detectado' : 'No detectado'
  return (
    <div className={`tool-dot ${state}`} title={`${label}: ${title}`}>
      <span className="tool-dot-mark" />
      {label}
    </div>
  )
}
