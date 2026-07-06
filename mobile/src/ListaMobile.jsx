import React from 'react'
import { createPortal } from 'react-dom'
import Cover from '@renderer/components/Cover.jsx'

/** Página completa de una lista (Populares, Mejor valorados…), en orden. */
export default function ListaMobile({ title, items, onOpenManga, onClose }) {
  return createPortal((
    <div className="m-ficha">
      <div className="m-ficha-top">
        <button className="rd-btn" onClick={onClose}>‹ Volver</button>
        <span className="m-lista-title">{title}</span>
      </div>
      <div className="m-ficha-scroll">
        <div className="m-lista-grid">
          {items.map((m, idx) => (
            <button key={m.id} className="card cover-card" onClick={() => onOpenManga(m)}>
              <div className="cover-wrap">
                <Cover url={m.coverUrl} alt={m.title} />
                <span className="m-lista-rank">{idx + 1}</span>
              </div>
              <div className="card-body"><div className="card-title" title={m.title}>{m.title}</div></div>
            </button>
          ))}
        </div>
      </div>
    </div>
  ), document.body)
}
