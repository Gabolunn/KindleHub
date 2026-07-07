import React, { useState, useEffect } from 'react'
import { createPortal } from 'react-dom'
import Cover from '@renderer/components/Cover.jsx'
import { timeAgo } from './PerfilMobile.jsx'

/** Historial de lectura completo (todo lo leído, con búsqueda). */
export default function HistorialMobile({ onOpenManga, onClose }) {
  const [items, setItems] = useState(null)
  const [q, setQ] = useState('')

  useEffect(() => {
    window.api.track.history().then(setItems).catch(() => setItems([]))
  }, [])

  const visible = (items || []).filter((h) => !q || h.title.toLowerCase().includes(q.toLowerCase()))

  return createPortal((
    <div className="m-ficha">
      <div className="m-ficha-top">
        <button className="rd-btn" onClick={onClose}>‹ Volver</button>
        <span className="m-lista-title">Historial</span>
      </div>
      <div className="m-ficha-scroll">
        <input
          className="m-ch-filter m-hist-search" type="search"
          placeholder="Buscar en el historial…"
          value={q} onChange={(e) => setQ(e.target.value)}
        />
        {items === null && <div className="loading">Cargando…</div>}
        {items !== null && visible.length === 0 && (
          <p className="m-empty-line">{q ? `Nada coincide con «${q}».` : 'Aún no hay lecturas registradas. Abre cualquier capítulo y aparecerá aquí.'}</p>
        )}
        {visible.map((h) => (
          <button
            key={h.key + '-' + h.chapterNum}
            className="m-hist-row"
            onClick={() => onOpenManga({ id: h.mangaId, title: h.title, source: h.source, coverUrl: h.coverUrl }, { chapterNum: h.chapterNum, page: h.page })}
          >
            <div className="m-hist-cover"><Cover url={h.coverUrl} alt={h.title} /></div>
            <div className="m-hist-info">
              <div className="m-hist-title">{h.title}</div>
              <div className="m-hist-sub">Cap. {h.chapterNum} · pág. {(h.page || 0) + 1} · {timeAgo(h.at)}</div>
            </div>
            <span className="m-ch-go">▶</span>
          </button>
        ))}
      </div>
    </div>
  ), document.body)
}
