import React, { useState } from 'react'
import { useApp } from './store.jsx'
import Toaster from './components/Toaster.jsx'
import DownloadsTray from './components/DownloadsTray.jsx'
import Manga from './pages/Manga.jsx'
import Libros from './pages/Libros.jsx'
import Biblioteca from './pages/Biblioteca.jsx'
import Configuracion from './pages/Configuracion.jsx'

const I = { width: 17, height: 17, viewBox: '0 0 18 18', fill: 'none', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round', strokeLinejoin: 'round' }
const NAV = [
  { key: 'manga', label: 'Manga', icon: (<svg {...I}><rect x="3.5" y="2.5" width="11" height="13" rx="1.5" /><line x1="6.5" y1="6" x2="11.5" y2="6" /><line x1="6.5" y1="9" x2="11.5" y2="9" /></svg>) },
  { key: 'libros', label: 'Libros', icon: (<svg {...I}><path d="M9 4.2C7.5 3.2 4.5 3.2 3 4.2V14c1.5-1 4.5-1 6 0 1.5-1 4.5-1 6 0V4.2C13.5 3.2 10.5 3.2 9 4.2Z" /><line x1="9" y1="4.2" x2="9" y2="14" /></svg>) },
  { key: 'biblioteca', label: 'Biblioteca', icon: (<svg {...I}><path d="M9 2.5 16 6 9 9.5 2 6Z" /><path d="M2.5 10 9 13.2 15.5 10" /></svg>) },
  { key: 'ajustes', label: 'Ajustes', icon: (<svg {...I}><line x1="3.5" y1="6" x2="14.5" y2="6" /><circle cx="7" cy="6" r="2.2" /><line x1="3.5" y1="12" x2="14.5" y2="12" /><circle cx="11" cy="12" r="2.2" /></svg>) }
]

export default function App() {
  const [page, setPage] = useState('manga')
  const { tools, usbDrives, settings } = useApp()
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
        {page === 'manga' && <Manga />}
        {page === 'libros' && <Libros />}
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
