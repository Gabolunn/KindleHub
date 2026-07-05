import React, { useState, useEffect, useCallback, useRef } from 'react'
import { createPortal } from 'react-dom'

const PREFS_KEY = 'kh-reader'
function loadPrefs() {
  try { return JSON.parse(localStorage.getItem(PREFS_KEY) || '{}') } catch { return {} }
}

/**
 * Lector de manga en streaming (sin descargar). Navega páginas con flechas/clic
 * y salta de capítulo. Recibe la lista completa de capítulos y el índice inicial.
 */
export default function Reader({ manga, chapters, startIndex, onClose }) {
  const prefs = loadPrefs()
  const [chIdx, setChIdx] = useState(startIndex)
  const [count, setCount] = useState(0)
  const [pageIdx, setPageIdx] = useState(0)
  const [imgs, setImgs] = useState({}) // index -> dataURL del capítulo actual
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [rtl, setRtl] = useState(!!prefs.rtl)
  const [two, setTwo] = useState(!!prefs.two)
  const [fit, setFit] = useState(prefs.fit || 'height')
  const [atEnd, setAtEnd] = useState(false)
  const reqId = useRef(0)
  const requested = useRef(new Set()) // páginas ya pedidas del capítulo actual

  const ch = chapters[chIdx]
  const step = two ? 2 : 1

  useEffect(() => {
    try { localStorage.setItem(PREFS_KEY, JSON.stringify({ rtl, two, fit })) } catch { /* noop */ }
  }, [rtl, two, fit])

  // Carga la lista de páginas del capítulo actual y precarga las primeras.
  useEffect(() => {
    if (!ch) return
    const myReq = ++reqId.current
    requested.current = new Set()
    setLoading(true); setError(''); setImgs({}); setPageIdx(0); setAtEnd(false); setCount(0)
    window.api.manga.pages({ chapterId: ch.id, source: ch.source })
      .then(({ count }) => {
        if (myReq !== reqId.current) return
        setCount(count)
        setLoading(false)
      })
      .catch((err) => {
        if (myReq !== reqId.current) return
        setError(err.message || 'No se pudo abrir el capítulo.')
        setLoading(false)
      })
  }, [ch])

  // Trae una página concreta (con caché en estado; null = cargando, '' = falló).
  const fetchPage = useCallback((i) => {
    if (i < 0 || i >= count || requested.current.has(i)) return
    requested.current.add(i)
    setImgs((cur) => ({ ...cur, [i]: null }))
    window.api.manga.page(ch.id, i)
      .then((d) => setImgs((c2) => ({ ...c2, [i]: d || '' })))
      .catch(() => setImgs((c2) => ({ ...c2, [i]: '' })))
  }, [ch, count])

  // Precarga la página actual y sus vecinas cuando cambian índice/estado.
  useEffect(() => {
    if (loading || !count) return
    for (const i of [pageIdx, pageIdx + 1, pageIdx + 2, pageIdx + 3]) fetchPage(i)
  }, [pageIdx, count, loading, two, fetchPage])

  const goChapter = useCallback((dir) => {
    const ni = chIdx + dir
    if (ni < 0 || ni >= chapters.length) return false
    setChIdx(ni)
    return true
  }, [chIdx, chapters.length])

  const next = useCallback(() => {
    setAtEnd(false)
    const ni = pageIdx + step
    if (ni >= count) {
      // fin del capítulo: pasa al siguiente si existe
      if (chIdx + 1 < chapters.length) goChapter(1)
      else setAtEnd(true)
      return
    }
    setPageIdx(ni)
  }, [pageIdx, step, count, chIdx, chapters.length, goChapter])

  const prev = useCallback(() => {
    setAtEnd(false)
    const ni = pageIdx - step
    if (ni < 0) {
      if (chIdx > 0) { setChIdx(chIdx - 1); /* arranca al inicio del anterior */ }
      return
    }
    setPageIdx(two && ni % 2 ? ni - 1 : ni)
  }, [pageIdx, step, two, chIdx])

  // Teclado. Registramos UN solo listener (deps []) y leemos las funciones
  // actuales vía ref, para no acumular listeners en cada render.
  const kb = useRef({})
  kb.current = { rtl, two, count, next, prev, onClose, setPageIdx, setRtl, setTwo }
  useEffect(() => {
    function onKey(e) {
      const h = kb.current
      const k = e.key
      if (k === 'ArrowRight') { h.rtl ? h.prev() : h.next(); e.preventDefault() }
      else if (k === 'ArrowLeft') { h.rtl ? h.next() : h.prev(); e.preventDefault() }
      else if (k === 'ArrowDown' || k === ' ' || k === 'PageDown') { h.next(); e.preventDefault() }
      else if (k === 'ArrowUp' || k === 'PageUp') { h.prev(); e.preventDefault() }
      else if (k === 'Home') h.setPageIdx(0)
      else if (k === 'End') h.setPageIdx(h.two && (h.count - 1) % 2 ? h.count - 2 : h.count - 1)
      else if (k === 'd' || k === 'D') h.setRtl((v) => !v)
      else if (k === '2') h.setTwo((v) => !v)
      else if (k === 'Escape') h.onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  function cycleFit() { setFit((f) => f === 'height' ? 'width' : f === 'width' ? 'original' : 'height') }

  const human = two
    ? `${pageIdx + 1}${pageIdx + 2 <= count ? '–' + (pageIdx + 2) : ''}`
    : `${pageIdx + 1}`

  // Página(s) a mostrar
  function Img({ i }) {
    if (i == null || i >= count) return null
    const d = imgs[i]
    if (d === undefined || d === null) return <div className="rd-spin"><span /></div>
    if (d === '') return <div className="rd-broken">Página {i + 1} no disponible</div>
    return <img src={d} alt={`Página ${i + 1}`} />
  }

  return createPortal((
    <div className={`rd-root fit-${fit} ${two ? 'two' : ''}`}>
      <div className="rd-top">
        <button className="rd-btn" onClick={onClose} title="Cerrar (Esc)">✕</button>
        <span className="rd-title">{manga.title}<span className="rd-chap"> · Cap. {ch?.chapter}</span></span>
        <span className="rd-spacer" />
        <button className={`rd-btn ${rtl ? 'on' : ''}`} onClick={() => setRtl((v) => !v)} title="Dirección de lectura (D)">
          {rtl ? '← Manga' : '→ Occidental'}
        </button>
        <button className={`rd-btn ${two ? 'on' : ''}`} onClick={() => setTwo((v) => !v)} title="Una o dos páginas (2)">
          {two ? '2 págs' : '1 pág'}
        </button>
        <button className="rd-btn" onClick={cycleFit} title="Ajuste de imagen">
          {fit === 'height' ? 'Alto' : fit === 'width' ? 'Ancho' : 'Real'}
        </button>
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
      ) : (
        <>
          <div className="rd-zone rd-zl" onClick={() => rtl ? next() : prev()} />
          <div className="rd-zone rd-zr" onClick={() => rtl ? prev() : next()} />
          <div className="rd-stage">
            {two ? (
              rtl
                ? <><Img i={pageIdx + 1} /><Img i={pageIdx} /></>
                : <><Img i={pageIdx} /><Img i={pageIdx + 1} /></>
            ) : <Img i={pageIdx} />}
          </div>
        </>
      )}

      <div className="rd-bottom">
        <button className="rd-nav" onClick={() => goChapter(-1)} disabled={chIdx <= 0} title="Capítulo anterior">‹‹</button>
        <button className="rd-nav" onClick={prev} title="Página anterior">‹</button>
        <span className="rd-count">{count ? `${human} / ${count}` : '—'}</span>
        <input
          type="range" className="rd-slider" min="0" max={Math.max(0, count - 1)} value={Math.min(pageIdx, Math.max(0, count - 1))}
          onChange={(e) => { const v = parseInt(e.target.value, 10); setPageIdx(two && v % 2 ? v - 1 : v); setAtEnd(false) }}
        />
        <button className="rd-nav" onClick={next} title="Página siguiente">›</button>
        <button className="rd-nav" onClick={() => goChapter(1)} disabled={chIdx >= chapters.length - 1} title="Capítulo siguiente">››</button>
      </div>
    </div>
  ), document.body)
}
