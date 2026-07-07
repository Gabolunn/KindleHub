import React, { useState, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { useApp } from '@renderer/store.jsx'
import Cover from '@renderer/components/Cover.jsx'

const fmtCount = (n) => n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1000 ? (n / 1000).toFixed(1) + 'k' : String(n)
const isSpanish = (l) => l === 'es' || l === 'es-la'

// lockedFrom (índice) llega sin sesión: desde ahí los capítulos van bloqueados.
export default function FichaMobile({ manga, chapters: initialChapters, onRead, onClose, lockedFrom = null, onGoAccount }) {
  const { toast } = useApp()
  const [followed, setFollowed] = useState(false)
  const [readSet, setReadSet] = useState({})
  const [stats, setStats] = useState(null)      // { rating, follows } (solo MangaDex)
  const [chFilter, setChFilter] = useState('')
  const [newestFirst, setNewestFirst] = useState(false)
  const [langMode, setLangMode] = useState('auto') // 'auto' | 'es' | 'en'
  const [chapters, setChapters] = useState(initialChapters)
  const [loadingLang, setLoadingLang] = useState(false)
  const [dlState, setDlState] = useState({})    // chapterId -> 'ok' | número de progreso 0-100
  const [menuCh, setMenuCh] = useState(null)    // capítulo del menú ⋯

  useEffect(() => {
    window.api.track.isFollowed(manga.title).then(setFollowed)
    window.api.track.readSet(manga.title).then(setReadSet)
    window.api.manga.stats?.(manga.id, manga.source).then(setStats).catch(() => {})
    // Marca los capítulos ya descargados.
    Promise.all(initialChapters.map((c) => window.api.downloads?.isDownloaded(c.id).then((ok) => [c.id, ok]).catch(() => [c.id, false])))
      .then((pairs) => setDlState(Object.fromEntries(pairs.filter(([, ok]) => ok).map(([id]) => [id, 'ok']))))
  }, [manga.title]) // eslint-disable-line react-hooks/exhaustive-deps

  // Selector de idioma: auto = prioriza tu preferencia con fallback; es/en = estricto.
  async function setLang(mode) {
    if (mode === langMode || loadingLang) return
    setLangMode(mode)
    if (mode === 'auto') { setChapters(initialChapters); return }
    setLoadingLang(true)
    try {
      const languages = mode === 'es' ? ['es-la', 'es'] : ['en']
      const list = await window.api.manga.chapters(manga.id, { source: manga.source, languages })
      setChapters(list)
    } catch (err) {
      toast('Error cambiando idioma: ' + err.message, 'error')
      setChapters([])
    } finally { setLoadingLang(false) }
  }

  const firstUnread = chapters.find((c) => !readSet[String(c.chapter)]) || chapters[0]

  // Avisos de idioma sobre la lista actual.
  const allEnglish = chapters.length > 0 && chapters.every((c) => c.language === 'en')
  const langNotice =
    loadingLang ? null
    : langMode === 'auto' && allEnglish ? 'Este manga no está disponible en español: se muestra en inglés.'
    : langMode !== 'auto' && chapters.length === 0 ? `No hay capítulos en ${langMode === 'es' ? 'español' : 'inglés'} — prueba el otro idioma.`
    : null

  // Lista visible: filtro por número/título conservando el índice original.
  const q = chFilter.trim().toLowerCase()
  let visible = chapters.map((ch, i) => ({ ch, i }))
  if (q) visible = visible.filter(({ ch }) => String(ch.chapter).toLowerCase().includes(q) || (ch.title || '').toLowerCase().includes(q))
  if (newestFirst) visible = [...visible].reverse()

  // Marca un capítulo y todos los anteriores como leídos (con Deshacer).
  async function markUpTo(ch) {
    const nums = chapters.filter((c) => parseFloat(c.chapter || 0) <= parseFloat(ch.chapter || 0)).map((c) => c.chapter)
    const prev = await window.api.track.markReadMany(manga.title, nums)
    setReadSet(await window.api.track.readSet(manga.title))
    setMenuCh(null)
    window.__showUndo?.(`${nums.length} capítulos marcados como leídos`, async () => {
      await window.api.track.restoreRead(manga.title, prev)
      setReadSet(await window.api.track.readSet(manga.title))
    })
  }

  async function toggleRead(ch) {
    const isRead = !!readSet[String(ch.chapter)]
    if (isRead) await window.api.track.markUnread(manga.title, ch.chapter)
    else await window.api.track.markRead(manga.title, ch.chapter)
    setReadSet(await window.api.track.readSet(manga.title))
    setMenuCh(null)
  }

  async function toggleFollow() {
    try {
      if (followed) {
        const maxNum = chapters.reduce((mx, c) => Math.max(mx, parseFloat(c.chapter) || 0), 0)
        await window.api.track.unfollow(manga.title)
        setFollowed(false)
        window.__showUndo?.('Dejaste de seguir esta serie', async () => {
          await window.api.track.follow({ title: manga.title, id: manga.id, source: manga.source, coverUrl: manga.coverUrl }, maxNum)
          setFollowed(true)
        })
      } else {
        const maxNum = chapters.reduce((mx, c) => Math.max(mx, parseFloat(c.chapter) || 0), 0)
        await window.api.track.follow({ title: manga.title, id: manga.id, source: manga.source, coverUrl: manga.coverUrl }, maxNum)
        setFollowed(true)
        toast('Siguiendo. Te avisaré de capítulos nuevos.', 'success')
      }
    } catch (err) { toast('Error: ' + err.message, 'error') }
  }

  async function downloadCh(ch) {
    if (dlState[ch.id] !== undefined) return // ya descargado o en curso
    setDlState((s) => ({ ...s, [ch.id]: 0 }))
    try {
      await window.api.downloads.download(manga, ch, (done, total) => {
        setDlState((s) => ({ ...s, [ch.id]: Math.round((done / total) * 100) }))
      })
      setDlState((s) => ({ ...s, [ch.id]: 'ok' }))
      toast(`Cap. ${ch.chapter} descargado para leer sin conexión.`, 'success')
    } catch (err) {
      setDlState((s) => { const n = { ...s }; delete n[ch.id]; return n })
      toast('Error descargando: ' + err.message, 'error')
    }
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
              {stats?.rating > 0 && <div className="ficha-stat"><div className="v accent">★ {stats.rating.toFixed(1)}</div><div className="l">Nota</div></div>}
              {stats?.follows > 0 && <div className="ficha-stat"><div className="v">{fmtCount(stats.follows)}</div><div className="l">Seguidores</div></div>}
              {manga.year && <div className="ficha-stat"><div className="v">{manga.year}</div><div className="l">Año</div></div>}
            </div>
          </div>
        </div>

        <div className="ficha-cta">
          <button className="btn primary" disabled={!chapters.length} onClick={() => onRead(chapters, chapters.indexOf(firstUnread), 0)}>
            {firstUnread && firstUnread !== chapters[0] ? `▶ Seguir · Cap. ${firstUnread.chapter}` : '▶ Leer'}
          </button>
          <button className={`btn ${followed ? 'following' : ''}`} onClick={toggleFollow}>{followed ? '★ Siguiendo' : '☆ Seguir'}</button>
        </div>

        {manga.description && <p className="ficha-syn" style={{ WebkitLineClamp: 6 }}>{manga.description}</p>}

        <h3 className="m-ficha-chtitle">Capítulos ({chapters.length})</h3>

        <div className="m-lang-row">
          <span className="m-lang-label">Idioma</span>
          <button className={`chip ${langMode === 'auto' ? 'on' : ''}`} onClick={() => setLang('auto')}>Auto</button>
          <button className={`chip ${langMode === 'es' ? 'on' : ''}`} onClick={() => setLang('es')}>Español</button>
          <button className={`chip ${langMode === 'en' ? 'on' : ''}`} onClick={() => setLang('en')}>English</button>
        </div>
        {langNotice && <div className="m-lang-notice">{langNotice}</div>}

        {lockedFrom != null && chapters.length > lockedFrom && (
          <div className="m-lock-banner">
            <span>🔒 Sin cuenta puedes leer los primeros {lockedFrom} capítulos de cada serie.</span>
            <button className="rd-btn" onClick={onGoAccount}>Crear cuenta gratis</button>
          </div>
        )}

        <div className="m-ch-tools">
          <input
            className="m-ch-filter" type="search" inputMode="decimal"
            placeholder="Buscar capítulo… (ej. 120)"
            value={chFilter} onChange={(e) => setChFilter(e.target.value)}
          />
          <button className="rd-btn" onClick={() => setNewestFirst((v) => !v)} title="Cambiar orden">
            {newestFirst ? '↓ Recientes' : '↑ Antiguos'}
          </button>
        </div>
        <div className="m-ch-list">
          {loadingLang && <div className="m-ch-empty">Cargando capítulos…</div>}
          {!loadingLang && visible.length === 0 && chapters.length > 0 && <div className="m-ch-empty">Ningún capítulo coincide con «{chFilter}».</div>}
          {!loadingLang && visible.map(({ ch, i }) => {
            const isRead = !!readSet[String(ch.chapter)]
            const dls = dlState[ch.id]
            const locked = lockedFrom != null && i >= lockedFrom
            if (locked) {
              return (
                <div key={ch.id} className="m-ch-row locked">
                  <button className="m-ch-main" onClick={onGoAccount}>
                    <span className="m-ch-num">Cap. {ch.chapter}</span>
                    <span className="m-ch-pages">{ch.pages ? ch.pages + ' pág.' : ''}</span>
                  </button>
                  <button className="m-ch-go-btn" onClick={onGoAccount}><span className="m-ch-lock">🔒</span></button>
                </div>
              )
            }
            return (
              <div key={ch.id} className={`m-ch-row ${isRead ? 'read' : ''}`}>
                <button className="m-ch-main" onClick={() => onRead(chapters, i, 0)}>
                  <span className="m-ch-num">Cap. {ch.chapter}</span>
                  {isRead && <span className="ch-read-mark">✓</span>}
                  {langMode === 'auto' && ch.language && !isSpanish(ch.language) && <span className="m-ch-lang">{ch.language.toUpperCase().slice(0, 2)}</span>}
                  <span className="m-ch-pages">{[ch.pages ? ch.pages + ' pág.' : '', ch.group || ''].filter(Boolean).join(' · ')}</span>
                </button>
                <button
                  className={`m-ch-dl ${dls === 'ok' ? 'done' : ''}`}
                  onClick={() => downloadCh(ch)}
                  title={dls === 'ok' ? 'Descargado' : 'Descargar para leer sin conexión'}
                >
                  {dls === 'ok' ? '✓' : typeof dls === 'number' ? dls + '%' : '⬇'}
                </button>
                <button className="m-ch-more" onClick={() => setMenuCh(ch)} title="Más opciones">⋯</button>
                <button className="m-ch-go-btn" onClick={() => onRead(chapters, i, 0)}><span className="m-ch-go">›</span></button>
              </div>
            )
          })}
        </div>
      </div>

      {menuCh && (
        <div className="m-sheet-back" onClick={() => setMenuCh(null)}>
          <div className="m-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="m-sheet-title">Capítulo {menuCh.chapter}</div>
            <button className="m-sheet-btn" onClick={() => markUpTo(menuCh)}>✓ Marcar este y anteriores como leídos</button>
            <button className="m-sheet-btn" onClick={() => toggleRead(menuCh)}>
              {readSet[String(menuCh.chapter)] ? '◻ Marcar como no leído' : '✓ Marcar como leído'}
            </button>
            <button className="m-sheet-btn cancel" onClick={() => setMenuCh(null)}>Cancelar</button>
          </div>
        </div>
      )}
    </div>
  ), document.body)
}
