import React, { useState, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { useApp } from '@renderer/store.jsx'
import Cover from '@renderer/components/Cover.jsx'

export default function FichaMobile({ manga, chapters, onRead, onClose }) {
  const { toast } = useApp()
  const [followed, setFollowed] = useState(false)
  const [readSet, setReadSet] = useState({})

  useEffect(() => {
    window.api.track.isFollowed(manga.title).then(setFollowed)
    window.api.track.readSet(manga.title).then(setReadSet)
  }, [manga.title])

  const firstUnread = chapters.find((c) => !readSet[String(c.chapter)]) || chapters[0]

  async function toggleFollow() {
    try {
      if (followed) {
        await window.api.track.unfollow(manga.title)
        setFollowed(false)
        toast('Dejaste de seguir.', 'info')
      } else {
        const maxNum = chapters.reduce((mx, c) => Math.max(mx, parseFloat(c.chapter) || 0), 0)
        await window.api.track.follow({ title: manga.title, id: manga.id, source: manga.source, coverUrl: manga.coverUrl }, maxNum)
        setFollowed(true)
        toast('Siguiendo. Te avisaré de capítulos nuevos.', 'success')
      }
    } catch (err) { toast('Error: ' + err.message, 'error') }
  }

  return createPortal((
    <div className="m-ficha">
      <div className="m-ficha-top">
        <button className="rd-btn" onClick={onClose}>‹ Volver</button>
      </div>
      <div className="m-ficha-scroll">
        <div className="m-ficha-head">
          <Cover url={manga.coverUrl} alt={manga.title} className="cover" big />
          <div className="m-ficha-meta">
            <h1 className="m-ficha-title">{manga.title}</h1>
            {manga.status && <div className="m-ficha-status">{manga.status}</div>}
            {manga.tags?.length > 0 && (
              <div className="ficha-tags">{manga.tags.map((t) => <span key={t} className="ficha-tag">{t}</span>)}</div>
            )}
            <div className="ficha-stats">
              <div className="ficha-stat"><div className="v">{chapters.length}</div><div className="l">Capítulos</div></div>
              <div className="ficha-stat"><div className="v accent">{(chapters[0]?.language || 'es').toUpperCase().slice(0, 2)}</div><div className="l">Idioma</div></div>
              {manga.year && <div className="ficha-stat"><div className="v">{manga.year}</div><div className="l">Año</div></div>}
            </div>
          </div>
        </div>

        <div className="ficha-cta">
          <button className="btn primary" onClick={() => onRead(chapters.indexOf(firstUnread), 0)}>
            {firstUnread !== chapters[0] ? `▶ Seguir · Cap. ${firstUnread.chapter}` : '▶ Leer'}
          </button>
          <button className={`btn ${followed ? 'following' : ''}`} onClick={toggleFollow}>{followed ? '★ Siguiendo' : '☆ Seguir'}</button>
        </div>

        {manga.description && <p className="ficha-syn" style={{ WebkitLineClamp: 6 }}>{manga.description}</p>}

        <h3 className="m-ficha-chtitle">Capítulos ({chapters.length})</h3>
        <div className="m-ch-list">
          {chapters.map((ch, i) => {
            const isRead = !!readSet[String(ch.chapter)]
            return (
              <button key={ch.id} className={`m-ch-row ${isRead ? 'read' : ''}`} onClick={() => onRead(i, 0)}>
                <span className="m-ch-num">Cap. {ch.chapter}</span>
                {isRead && <span className="ch-read-mark">✓</span>}
                <span className="m-ch-pages">{ch.pages ? ch.pages + ' pág.' : ''}</span>
                <span className="m-ch-go">›</span>
              </button>
            )
          })}
        </div>
      </div>
    </div>
  ), document.body)
}
