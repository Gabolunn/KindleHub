import React, { useState, useEffect, useCallback, useRef } from 'react'
import { createPortal } from 'react-dom'

const PREFS_KEY = 'kh-reader'
function loadPrefs() {
  try { return JSON.parse(localStorage.getItem(PREFS_KEY) || '{}') } catch { return {} }
}

/**
 * Lector de manga en streaming (sin descargar). Páginas con flechas/clic, salto
 * de capítulo, modo webtoon (tira vertical), zoom (Ctrl+rueda), y guarda progreso
 * y capítulos leídos. Recibe la lista de capítulos, el índice inicial y la página.
 */
export default function Reader({ manga, chapters, startIndex, startPage = 0, onClose }) {
  const prefs = loadPrefs()
  const [chIdx, setChIdx] = useState(startIndex)
  const [count, setCount] = useState(0)
  const [pageIdx, setPageIdx] = useState(0)
  const [imgs, setImgs] = useState({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [rtl, setRtl] = useState(!!prefs.rtl)
  const [mode, setMode] = useState(prefs.mode || 'single') // 'single' | 'double' | 'webtoon'
  const [fit, setFit] = useState(prefs.fit || 'height')
  const [zoom, setZoom] = useState(1)
  const [atEnd, setAtEnd] = useState(false)
  const [webtoonUpto, setWebtoonUpto] = useState(6) // páginas renderizadas en webtoon
  const reqId = useRef(0)
  const requested = useRef(new Set())
  const firstLoad = useRef(true)
  const stageRef = useRef(null)
  const rootRef = useRef(null)

  // Foco en el lector al abrir, para que las teclas (Esc, flechas) funcionen
  // aunque se haya abierto con un clic fuera de él (p. ej. desde Inicio).
  useEffect(() => { rootRef.current?.focus() }, [])

  // Móvil: mantiene la pantalla encendida mientras se lee (no-op en escritorio).
  useEffect(() => {
    window.api.reader?.keepAwake?.(true)
    return () => { window.api.reader?.keepAwake?.(false) }
  }, [])

  // Doble clic/toque en el centro: alterna zoom.
  const onDblClick = useCallback(() => setZoom((z) => (z === 1 ? 1.8 : 1)), [])

  const ch = chapters[chIdx]
  const two = mode === 'double'
  const webtoon = mode === 'webtoon'
  const step = two ? 2 : 1

  useEffect(() => {
    try { localStorage.setItem(PREFS_KEY, JSON.stringify({ rtl, mode, fit })) } catch { /* noop */ }
  }, [rtl, mode, fit])

  // Carga la lista de páginas del capítulo actual.
  useEffect(() => {
    if (!ch) return
    const myReq = ++reqId.current
    requested.current = new Set()
    setLoading(true); setError(''); setImgs({}); setAtEnd(false); setCount(0); setWebtoonUpto(6)
    window.api.manga.pages({ chapterId: ch.id, source: ch.source })
      .then(({ count }) => {
        if (myReq !== reqId.current) return
        setCount(count)
        // Retoma en la página guardada sólo la primera vez que se abre el lector.
        const start = firstLoad.current ? Math.min(startPage, Math.max(0, count - 1)) : 0
        firstLoad.current = false
        setPageIdx(two && start % 2 ? start - 1 : start)
        setLoading(false)
      })
      .catch((err) => {
        if (myReq !== reqId.current) return
        setError(err.message || 'No se pudo abrir el capítulo.')
        setLoading(false)
      })
  }, [ch]) // eslint-disable-line react-hooks/exhaustive-deps

  const fetchPage = useCallback((i) => {
    if (i < 0 || i >= count || requested.current.has(i)) return
    requested.current.add(i)
    setImgs((cur) => ({ ...cur, [i]: null }))
    window.api.manga.page(ch.id, i)
      .then((d) => setImgs((c2) => ({ ...c2, [i]: d || '' })))
      .catch(() => setImgs((c2) => ({ ...c2, [i]: '' })))
  }, [ch, count])

  // Una página fallida se puede volver a pedir tocándola.
  const retryPage = useCallback((i) => {
    requested.current.delete(i)
    fetchPage(i)
  }, [fetchPage])

  // Precarga: en paginado, la actual y vecinas; en webtoon, hasta webtoonUpto.
  useEffect(() => {
    if (loading || !count) return
    if (webtoon) {
      for (let i = 0; i < Math.min(webtoonUpto, count); i++) fetchPage(i)
    } else {
      for (const i of [pageIdx, pageIdx + 1, pageIdx + 2, pageIdx + 3]) fetchPage(i)
    }
  }, [pageIdx, count, loading, mode, webtoonUpto, fetchPage])

  // Guarda progreso al cambiar de página/capítulo (barato, JSON local).
  useEffect(() => {
    if (loading || !ch || !count) return
    const t = setTimeout(() => {
      window.api.track.saveProgress({
        title: manga.title, coverUrl: manga.coverUrl || '', mangaId: manga.id, source: ch.source,
        chapterId: ch.id, chapterNum: ch.chapter, chapterIdx: chIdx, page: pageIdx, pages: count,
        totalChapters: chapters.length
      })
    }, 400)
    return () => clearTimeout(t)
  }, [chIdx, pageIdx, count, loading]) // eslint-disable-line react-hooks/exhaustive-deps

  // Marca el capítulo como leído al llegar a su última página.
  useEffect(() => {
    if (loading || !ch || !count) return
    if (pageIdx >= count - step) window.api.track.markRead(manga.title, ch.chapter)
  }, [pageIdx, count, loading]) // eslint-disable-line react-hooks/exhaustive-deps

  const goChapter = useCallback((dir) => {
    const ni = chIdx + dir
    if (ni < 0 || ni >= chapters.length) return false
    if (dir > 0 && ch) window.api.track.markRead(manga.title, ch.chapter) // avanzar = leído
    setChIdx(ni)
    return true
  }, [chIdx, chapters.length, ch, manga.title])

  const next = useCallback(() => {
    setAtEnd(false)
    const ni = pageIdx + step
    if (ni >= count) {
      if (chIdx + 1 < chapters.length) goChapter(1)
      else setAtEnd(true)
      return
    }
    setPageIdx(ni)
  }, [pageIdx, step, count, chIdx, chapters.length, goChapter])

  const prev = useCallback(() => {
    setAtEnd(false)
    const ni = pageIdx - step
    if (ni < 0) { if (chIdx > 0) setChIdx(chIdx - 1); return }
    setPageIdx(two && ni % 2 ? ni - 1 : ni)
  }, [pageIdx, step, two, chIdx])

  // Teclado: un solo listener, funciones actuales vía ref.
  const kb = useRef({})
  kb.current = { rtl, count, step, webtoon, next, prev, onClose, setPageIdx, setRtl, setMode, setZoom }
  useEffect(() => {
    function onKey(e) {
      const h = kb.current
      const k = e.key
      if (h.webtoon && (k === 'ArrowDown' || k === 'ArrowUp' || k === ' ')) return // scroll natural
      if (k === 'ArrowRight') { h.rtl ? h.prev() : h.next(); e.preventDefault() }
      else if (k === 'ArrowLeft') { h.rtl ? h.next() : h.prev(); e.preventDefault() }
      else if (k === 'ArrowDown' || k === ' ' || k === 'PageDown') { h.next(); e.preventDefault() }
      else if (k === 'ArrowUp' || k === 'PageUp') { h.prev(); e.preventDefault() }
      else if (k === 'Home') h.setPageIdx(0)
      else if (k === 'End') h.setPageIdx(Math.max(0, h.count - h.step))
      else if (k === 'd' || k === 'D') h.setRtl((v) => !v)
      else if (k === '+' || k === '=') h.setZoom((z) => Math.min(3, z + 0.15))
      else if (k === '-') h.setZoom((z) => Math.max(0.5, z - 0.15))
      else if (k === '0') h.setZoom(1)
      else if (k === 'Escape') { h.onClose(); e.preventDefault(); e.stopPropagation() }
    }
    // Captura para interceptar Escape/flechas antes que el propio navegador.
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [])

  // Ctrl + rueda para hacer zoom.
  function onWheel(e) {
    if (!e.ctrlKey) return
    e.preventDefault()
    setZoom((z) => Math.max(0.5, Math.min(3, z + (e.deltaY < 0 ? 0.12 : -0.12))))
  }

  // Webtoon: al acercarse al fondo, renderiza más páginas.
  function onScroll(e) {
    if (!webtoon) return
    const el = e.currentTarget
    if (el.scrollTop + el.clientHeight > el.scrollHeight - 1400) {
      setWebtoonUpto((n) => Math.min(count, n + 4))
    }
  }

  function cycleMode() { setMode((m) => m === 'single' ? 'double' : m === 'double' ? 'webtoon' : 'single') }
  function cycleFit() { setFit((f) => f === 'height' ? 'width' : f === 'width' ? 'original' : 'height') }

  const human = two ? `${pageIdx + 1}${pageIdx + 2 <= count ? '–' + (pageIdx + 2) : ''}` : `${pageIdx + 1}`
  const modeLabel = mode === 'single' ? '1 pág' : mode === 'double' ? '2 págs' : 'Webtoon'

  function Img({ i }) {
    if (i == null || i >= count) return null
    const d = imgs[i]
    if (d === undefined || d === null) return <div className="rd-spin"><span /></div>
    if (d === '') {
      return (
        <div className="rd-broken rd-retry" onClick={() => retryPage(i)} role="button">
          Página {i + 1} no disponible<br /><small>Toca para reintentar</small>
        </div>
      )
    }
    return <img src={d} alt={`Página ${i + 1}`} />
  }

  const rootCls = `rd-root ${webtoon ? 'webtoon' : 'fit-' + fit} ${two ? 'two' : ''}`

  return createPortal((
    <div className={rootCls} style={{ '--rd-zoom': zoom }} ref={rootRef} tabIndex={-1}>
      <div className="rd-top">
        <button className="rd-btn" onClick={onClose} title="Cerrar (Esc)">✕</button>
        <span className="rd-title">{manga.title}<span className="rd-chap"> · Cap. {ch?.chapter}</span></span>
        <span className="rd-spacer" />
        {!webtoon && (
          <button className={`rd-btn ${rtl ? 'on' : ''}`} onClick={() => setRtl((v) => !v)} title="Dirección (D)">
            {rtl ? '← Manga' : '→ Occidental'}
          </button>
        )}
        <button className="rd-btn" onClick={cycleMode} title="Modo de vista">{modeLabel}</button>
        {!webtoon && <button className="rd-btn" onClick={cycleFit} title="Ajuste">{fit === 'height' ? 'Alto' : fit === 'width' ? 'Ancho' : 'Real'}</button>}
        {zoom !== 1 && <button className="rd-btn on" onClick={() => setZoom(1)} title="Restablecer zoom">{Math.round(zoom * 100)}%</button>}
      </div>

      {loading ? (
        <div className="rd-stage"><div className="rd-loading">Cargando capítulo…</div></div>
      ) : error ? (
        <div className="rd-stage"><div className="rd-loading rd-err">{error}</div></div>
      ) : atEnd ? (
        <div className="rd-stage">
          <div className="rd-end">
            <div className="rd-end-mark">終</div>
            <div>Fin del último capítulo disponible.</div>
            <button className="rd-cta" onClick={onClose}>Cerrar</button>
          </div>
        </div>
      ) : webtoon ? (
        <div className="rd-stage webtoon" ref={stageRef} onScroll={onScroll} onWheel={onWheel} onDoubleClick={onDblClick}>
          <div className="rd-strip">
            {Array.from({ length: Math.min(webtoonUpto, count) }, (_, i) => <Img key={i} i={i} />)}
            {webtoonUpto < count && <div className="rd-spin"><span /></div>}
          </div>
        </div>
      ) : (
        <>
          <div className="rd-zone rd-zl" onClick={() => rtl ? next() : prev()} />
          <div className="rd-zone rd-zr" onClick={() => rtl ? prev() : next()} />
          <div className="rd-stage" onWheel={onWheel} onDoubleClick={onDblClick}>
            {two ? (
              rtl ? <><Img i={pageIdx + 1} /><Img i={pageIdx} /></> : <><Img i={pageIdx} /><Img i={pageIdx + 1} /></>
            ) : <Img i={pageIdx} />}
          </div>
        </>
      )}

      <div className="rd-bottom">
        <button className="rd-nav" onClick={() => goChapter(-1)} disabled={chIdx <= 0} title="Capítulo anterior">‹‹</button>
        {!webtoon && <button className="rd-nav" onClick={prev} title="Página anterior">‹</button>}
        <span className="rd-count">{webtoon ? `Cap. ${ch?.chapter}` : (count ? `${human} / ${count}` : '—')}</span>
        {!webtoon && (
          <input
            type="range" className="rd-slider" min="0" max={Math.max(0, count - 1)} value={Math.min(pageIdx, Math.max(0, count - 1))}
            onChange={(e) => { const v = parseInt(e.target.value, 10); setPageIdx(two && v % 2 ? v - 1 : v); setAtEnd(false) }}
          />
        )}
        {webtoon && <span className="rd-spacer" />}
        {!webtoon && <button className="rd-nav" onClick={next} title="Página siguiente">›</button>}
        <button className="rd-nav" onClick={() => goChapter(1)} disabled={chIdx >= chapters.length - 1} title="Capítulo siguiente">››</button>
      </div>
    </div>
  ), document.body)
}
