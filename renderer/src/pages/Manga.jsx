import React, { useState, useEffect, useRef } from 'react'
import { useApp } from '../store.jsx'
import Reader from '../components/Reader.jsx'
import Cover from '../components/Cover.jsx'

const LANGS = ['es-la', 'es', 'en']

export default function Manga({ openRequest }) {
  const { toast, settings, saveSettings, jobs, usbDrives } = useApp()
  const layout = settings?.mangaLayout || 'explorar'
  const lastReq = useRef(null)

  const [sources, setSources] = useState([]) // sólo para el fallback interno de capítulos
  const [query, setQuery] = useState('')
  const [results, setResults] = useState([])
  const [loading, setLoading] = useState(false)
  const [searched, setSearched] = useState(false)
  const [filter, setFilter] = useState('todos')

  const [selected, setSelected] = useState(null)
  const [chapters, setChapters] = useState([])
  const [loadingCh, setLoadingCh] = useState(false)
  const [sel, setSel] = useState(() => new Set())

  const [dataSaver, setDataSaver] = useState(false)
  const [bulk, setBulk] = useState({ active: false, done: 0, total: 0, current: '', skipped: 0, failed: 0 })
  const [rangeFrom, setRangeFrom] = useState('')
  const [rangeTo, setRangeTo] = useState('')
  const [readerAt, setReaderAt] = useState(null) // índice del capítulo en lectura, o null
  const [readerStartPage, setReaderStartPage] = useState(0)
  const [followed, setFollowed] = useState(false)
  const [readSet, setReadSet] = useState({})
  const cancelRef = useRef(false)

  useEffect(() => {
    window.api.manga.sources().then(setSources)
  }, [])

  // Petición de abrir un manga desde Inicio (con reanudación opcional).
  useEffect(() => {
    if (openRequest && openRequest !== lastReq.current) {
      lastReq.current = openRequest
      openManga(openRequest.manga, openRequest.resume)
    }
  }) // eslint-disable-line react-hooks/exhaustive-deps

  function setLayout(l) {
    saveSettings({ mangaLayout: l })
  }

  async function search(e) {
    e?.preventDefault()
    if (!query.trim()) return
    setLoading(true)
    setSearched(true)
    setSelected(null)
    try {
      setResults(await window.api.manga.searchAll(query))
    } catch (err) {
      toast('Error buscando manga: ' + err.message, 'error')
    } finally {
      setLoading(false)
    }
  }

  const norm = (t) => (t || '').toLowerCase().replace(/[^a-z0-9]/g, '')

  async function openManga(m, resume = null) {
    setSelected(m)
    setChapters([])
    setSel(new Set())
    setLoadingCh(true)
    window.api.track.isFollowed(m.title).then(setFollowed)
    window.api.track.readSet(m.title).then(setReadSet)
    try {
      let ch = []
      try {
        ch = await window.api.manga.chapters(m.id, { source: m.source, languages: LANGS })
      } catch {
        ch = []
      }

      // Fallback: si la fuente elegida no tiene capítulos, prueba las otras por título.
      if (ch.length === 0) {
        const others = sources.map((s) => s.id).filter((id) => id !== m.source)
        for (const src of others) {
          try {
            const res = await window.api.manga.search(m.title, src)
            const match =
              res.find((r) => norm(r.title) === norm(m.title)) ||
              res.find((r) => norm(r.title).includes(norm(m.title)) || norm(m.title).includes(norm(r.title))) ||
              res[0]
            if (!match) continue
            const ch2 = await window.api.manga.chapters(match.id, { source: src, languages: LANGS })
            if (ch2.length) {
              ch = ch2
              setSelected({ ...m, id: match.id, source: src, coverUrl: m.coverUrl || match.coverUrl })
              break
            }
          } catch {
            /* probar siguiente fuente */
          }
        }
      }

      setChapters(ch)
      if (ch.length === 0) toast('No se encontraron capítulos en ninguna fuente.', 'info')
      else if (resume) {
        const idx = ch.findIndex((c) => String(c.chapter) === String(resume.chapterNum))
        if (idx >= 0) openReaderAt(idx, resume.page || 0)
      }
    } catch (err) {
      toast('Error cargando capítulos: ' + err.message, 'error')
    } finally {
      setLoadingCh(false)
    }
  }

  function toggleCh(id) {
    setSel((s) => {
      const n = new Set(s)
      n.has(id) ? n.delete(id) : n.add(id)
      return n
    })
  }
  const allSelected = chapters.length > 0 && sel.size === chapters.length
  function toggleAll() {
    setSel(allSelected ? new Set() : new Set(chapters.map((c) => c.id)))
  }

  async function downloadOne(ch) {
    toast(`Descargando capítulo ${ch.chapter}…`, 'info')
    try {
      const r = await doDownload(ch)
      if (r?.warning) toast(`Cap. ${ch.chapter} descargado, sin convertir: ${r.warning}`, 'error')
      else toast(`Capítulo ${ch.chapter} listo.`, 'success')
    } catch (err) {
      toast(`Error con el capítulo ${ch.chapter}: ${err.message}`, 'error')
    }
  }

  async function doDownload(ch) {
    return window.api.manga.download({
      chapterId: ch.id,
      source: ch.source || selected.source,
      mangaTitle: selected.title,
      mangaId: selected.id,
      chapterNumber: ch.chapter,
      chapterLang: ch.language,
      pages: ch.pages,
      coverUrl: selected.coverUrl,
      dataSaver
    })
  }

  async function runBulk(list, { send = false } = {}) {
    if (!list.length) {
      toast('No hay capítulos seleccionados.', 'info')
      return
    }
    if (list.length > 5 && !confirm(`¿Procesar ${list.length} capítulos?${send ? ' Se descargarán, convertirán y enviarán.' : ''}\n\nPodrás cancelar; los que ya tengas se saltan.`)) return

    cancelRef.current = false
    const lib = await window.api.library.list()
    const existing = new Set(lib.filter((i) => i.type === 'manga').map((i) => i.title))
    setBulk({ active: true, done: 0, total: list.length, current: '', skipped: 0, failed: 0 })
    let done = 0, skipped = 0, failed = 0

    for (const ch of list) {
      if (cancelRef.current) break
      const title = `${selected.title} — Cap. ${ch.chapter}`
      if (existing.has(title) && !send) {
        skipped++; done++
        setBulk((b) => ({ ...b, done, skipped, current: `Cap. ${ch.chapter} (ya estaba)` }))
        continue
      }
      setBulk((b) => ({ ...b, current: `Cap. ${ch.chapter}` }))
      try {
        const res = await doDownload(ch)
        if (send && res?.item) {
          if (usbDrives.length) await window.api.usb.copy(res.item.id)
          else await window.api.library.send(res.item.id)
        }
      } catch {
        failed++
      }
      done++
      setBulk((b) => ({ ...b, done, failed }))
    }
    setBulk((b) => ({ ...b, active: false }))
    toast(
      cancelRef.current ? `Cancelado. ${done} procesados.` : `¡Listo! ${done - skipped - failed} ${send ? 'enviados' : 'nuevos'}, ${skipped} ya estaban, ${failed} fallidos.`,
      cancelRef.current ? 'info' : 'success',
      8000
    )
  }

  function downloadRange() {
    const a = parseFloat(rangeFrom)
    const b = parseFloat(rangeTo)
    if (isNaN(a) || isNaN(b)) {
      toast('Indica los capítulos "desde" y "hasta".', 'info')
      return
    }
    const lo = Math.min(a, b)
    const hi = Math.max(a, b)
    const range = chapters.filter((c) => {
      const n = parseFloat(c.chapter)
      return !isNaN(n) && n >= lo && n <= hi
    })
    if (!range.length) {
      toast('No hay capítulos en ese rango.', 'info')
      return
    }
    runBulk(range, { send: false })
  }

  async function toggleFollow() {
    if (!selected) return
    try {
      if (followed) {
        await window.api.track.unfollow(selected.title)
        setFollowed(false)
        toast(`Dejaste de seguir "${selected.title}".`, 'info')
      } else {
        const maxNum = chapters.reduce((mx, c) => Math.max(mx, parseFloat(c.chapter) || 0), 0)
        await window.api.track.follow({ title: selected.title, id: selected.id, source: selected.source, coverUrl: selected.coverUrl }, maxNum)
        setFollowed(true)
        toast(`Sigues "${selected.title}". Te avisaré de capítulos nuevos.`, 'success')
      }
    } catch (err) {
      toast('Error: ' + err.message, 'error')
    }
  }

  function openReaderAt(i, page = 0) {
    setReaderStartPage(page)
    setReaderAt(i)
  }
  function closeReader() {
    setReaderAt(null)
    if (selected) window.api.track.readSet(selected.title).then(setReadSet) // refresca ✓
  }

  const targets = sel.size ? chapters.filter((c) => sel.has(c.id)) : chapters
  const filteredResults = results.filter((m) => {
    if (filter === 'curso') return /ongoing|en curso/i.test(m.status || '')
    if (filter === 'completo') return /completed|complete/i.test(m.status || '')
    return true
  })

  const fichaProps = {
    manga: selected, chapters, loadingCh, sel, toggleCh, toggleAll, allSelected,
    dataSaver, setDataSaver, bulk, cancel: () => { cancelRef.current = true },
    mangaFormat: settings?.mangaFormat || 'mobi', setFormat: (f) => saveSettings({ mangaFormat: f }),
    targets, kindleConnected: usbDrives.length > 0,
    rangeFrom, rangeTo, setRangeFrom, setRangeTo, onDownloadRange: downloadRange,
    followed, onToggleFollow: toggleFollow, readSet,
    onRead: (ch) => { const i = chapters.indexOf(ch); if (i >= 0) openReaderAt(i) },
    onDownloadOne: downloadOne,
    onDownloadAll: () => runBulk(chapters, { send: false }),
    onDownloadSel: () => runBulk(targets, { send: false }),
    onSendSel: () => runBulk(targets, { send: true })
  }

  return (
    <div className="page">
      <div className="manga-top">
        <h1>Manga</h1>
        <div className="layout-toggle">
          <button className={layout === 'explorar' ? 'active' : ''} onClick={() => setLayout('explorar')}>Explorar</button>
          <button className={layout === 'galeria' ? 'active' : ''} onClick={() => setLayout('galeria')}>Galería</button>
        </div>
      </div>

      {layout === 'explorar' ? (
        <div className="explorar">
          <div className="results-col">
            <div className="col-search">
              <form className="col-search-row" onSubmit={search}>
                <input placeholder="Buscar manga…" value={query} onChange={(e) => setQuery(e.target.value)} />
                <button className="btn small primary" type="submit" disabled={loading}>{loading ? '…' : 'Ir'}</button>
              </form>
            </div>
            {searched && <div className="results-count">{filteredResults.length} resultados</div>}
            <div className="result-list">
              {filteredResults.map((m) => (
                <button key={m.id} className={`result-item ${selected?.id === m.id ? 'active' : ''}`} onClick={() => openManga(m)}>
                  <Cover url={m.coverUrl} alt={m.title} className="result-thumb" />
                  <div>
                    <div className="result-title">{m.title}</div>
                    <div className="result-sub">{[m.year, m.status].filter(Boolean).join(' · ')}</div>
                  </div>
                </button>
              ))}
              {!loading && searched && filteredResults.length === 0 && <div className="empty">Sin resultados.</div>}
            </div>
          </div>
          <Ficha {...fichaProps} />
        </div>
      ) : (
        <div className="galeria">
          <div className="gallery-main">
            <form className="searchbar" onSubmit={search}>
              <input placeholder="Buscar manga por nombre…" value={query} onChange={(e) => setQuery(e.target.value)} />
              <button className="btn primary" type="submit" disabled={loading}>{loading ? 'Buscando…' : 'Buscar'}</button>
            </form>
            <div className="filter-chips">
              {[['todos', 'Todos'], ['curso', 'En curso'], ['completo', 'Completo']].map(([k, l]) => (
                <button key={k} className={`chip-btn ${filter === k ? 'active' : ''}`} onClick={() => setFilter(k)}>{l}</button>
              ))}
            </div>
            {loading && <div className="loading">Cargando…</div>}
            {!loading && searched && filteredResults.length === 0 && <div className="empty">Sin resultados.</div>}
            <div className="gallery-grid">
              {filteredResults.map((m) => (
                <button key={m.id} className="gcard" onClick={() => openManga(m)}>
                  <div className="gcard-cover">
                    <Cover url={m.coverUrl} alt={m.title} />
                    <span className="gcard-bar" />
                    <span className="gcard-title">{m.title}</span>
                  </div>
                  <div className="gcard-caps">{m.status || ''}</div>
                </button>
              ))}
            </div>
          </div>
          <div className="gallery-side">
            <KindleCard drives={usbDrives} />
            <ProcessQueue jobs={jobs} />
          </div>
          {selected && <FichaModal {...fichaProps} onClose={() => setSelected(null)} />}
        </div>
      )}

      {readerAt != null && selected && chapters[readerAt] && (
        <Reader
          manga={selected}
          chapters={chapters}
          startIndex={readerAt}
          startPage={readerStartPage}
          onClose={closeReader}
        />
      )}
    </div>
  )
}

function Ficha(props) {
  const { manga } = props
  if (!manga) return <div className="ficha"><div className="ficha-empty">Busca y elige un manga para ver su ficha y capítulos.</div></div>
  return <div className="ficha"><FichaBody {...props} /></div>
}

function FichaModal(props) {
  return (
    <div className="modal-overlay" onClick={props.onClose}>
      <div className="modal ficha" onClick={(e) => e.stopPropagation()}>
        <button className="btn ghost small modal-close" onClick={props.onClose}>✕ Cerrar</button>
        <FichaBody {...props} />
      </div>
    </div>
  )
}

function FichaBody({ manga, chapters, loadingCh, sel, toggleCh, toggleAll, allSelected, dataSaver, setDataSaver, bulk, cancel, mangaFormat, setFormat, targets, kindleConnected, rangeFrom, rangeTo, setRangeFrom, setRangeTo, onDownloadRange, followed, onToggleFollow, readSet = {}, onRead, onDownloadOne, onDownloadAll, onDownloadSel, onSendSel }) {
  const firstUnread = chapters.find((c) => !readSet[String(c.chapter)])
  return (
    <>
      <div className="ficha-head">
        <Cover url={manga.coverUrl} alt={manga.title} className="cover" big />
        <div>
          <h2 className="ficha-title">{manga.title}</h2>
          {manga.status && <div className="ficha-author">{manga.status}</div>}
          {manga.tags?.length > 0 && (
            <div className="ficha-tags">
              {manga.tags.map((t) => <span key={t} className="ficha-tag">{t}</span>)}
            </div>
          )}
          <div className="ficha-stats">
            <div className="ficha-stat"><div className="v">{chapters.length}</div><div className="l">Capítulos</div></div>
            <div className="ficha-stat"><div className="v accent">{(chapters[0]?.language || 'es').toUpperCase().slice(0, 2)}</div><div className="l">Idioma</div></div>
            {manga.year && <div className="ficha-stat"><div className="v">{manga.year}</div><div className="l">Año</div></div>}
          </div>
          <div className="ficha-cta">
            <button className="btn primary" disabled={!chapters.length} onClick={() => onRead(firstUnread || chapters[0])}>
              {firstUnread && firstUnread !== chapters[0] ? `▶ Seguir leyendo · Cap. ${firstUnread.chapter}` : '▶ Leer'}
            </button>
            <button className={`btn ${followed ? 'following' : ''}`} onClick={onToggleFollow}>
              {followed ? '★ Siguiendo' : '☆ Seguir'}
            </button>
          </div>
          <p className="ficha-syn">{manga.description || 'Sin descripción.'}</p>
        </div>
      </div>

      {bulk.active && (
        <div className="bulk-bar" style={{ margin: '0 26px 8px' }}>
          <div className="bulk-info">{bulk.done}/{bulk.total} · {bulk.current}{bulk.skipped ? ` · ${bulk.skipped} saltados` : ''}{bulk.failed ? ` · ${bulk.failed} fallidos` : ''}</div>
          <div className="progress"><div className="progress-bar" style={{ width: `${Math.round((bulk.done / bulk.total) * 100)}%` }} /></div>
          <button className="btn small danger" onClick={cancel}>Cancelar</button>
        </div>
      )}

      <div className="ficha-chapters">
        <div className="ficha-ch-head">
          <h3>Capítulos {chapters.length ? `(${chapters.length})` : ''}</h3>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            {chapters.length > 0 && (
              <div className="ch-range">
                <span>Rango</span>
                <input type="number" placeholder="desde" value={rangeFrom} onChange={(e) => setRangeFrom(e.target.value)} disabled={bulk.active} />
                <input type="number" placeholder="hasta" value={rangeTo} onChange={(e) => setRangeTo(e.target.value)} disabled={bulk.active} />
                <button className="btn small" onClick={onDownloadRange} disabled={bulk.active}>Descargar</button>
              </div>
            )}
            {sel.size > 0 && <span className="ch-sel-info">{sel.size} sel.</span>}
            {chapters.length > 0 && (
              <label className="check inline" style={{ fontSize: 12.5 }}>
                <input type="checkbox" checked={allSelected} onChange={toggleAll} /> Todo
              </label>
            )}
          </div>
        </div>
        {loadingCh && <div className="loading">Cargando capítulos…</div>}
        {chapters.map((ch) => {
          const isRead = !!readSet[String(ch.chapter)]
          return (
          <div key={ch.id} className={`ch-row ${isRead ? 'read' : ''}`}>
            <input className="ch-check" type="checkbox" checked={sel.has(ch.id)} onChange={() => toggleCh(ch.id)} />
            <span className="ch-num">Cap. {ch.chapter}</span>
            <span className="ch-name">{isRead && <span className="ch-read-mark" title="Leído">✓</span>}{ch.title || ''}</span>
            <span className="ch-lang">{ch.language}</span>
            <span className="ch-size">{ch.pages ? ch.pages + ' pág.' : ''}</span>
            <button className="btn small primary ch-read" onClick={() => onRead(ch)} disabled={bulk.active} title="Leer ahora sin descargar">Leer</button>
            <button className="btn small ch-dl" onClick={() => onDownloadOne(ch)} disabled={bulk.active} title="Descargar este capítulo">↓</button>
          </div>
          )
        })}
      </div>

      <div className="action-bar">
        <div className="ab-format">
          <span className="l">Formato</span>
          <select value={mangaFormat} onChange={(e) => setFormat(e.target.value)} disabled={bulk.active}>
            <option value="mobi">MOBI</option>
            <option value="azw3">AZW3</option>
            <option value="kfx">KFX</option>
            <option value="pdf">PDF</option>
            <option value="epub">EPUB</option>
          </select>
        </div>
        <label className="check inline small"><input type="checkbox" checked={dataSaver} onChange={(e) => setDataSaver(e.target.checked)} disabled={bulk.active} /> Ahorro datos</label>
        <span className="ab-count">{sel.size ? `${sel.size} seleccionados` : `${chapters.length} capítulos`}</span>
        <div className="ab-spacer" />
        <button className="btn" disabled={bulk.active || !chapters.length} onClick={onDownloadSel}>
          {sel.size ? 'Solo descargar' : 'Descargar todo'}
        </button>
        <button className="btn primary" disabled={bulk.active || !chapters.length} onClick={onSendSel}>
          {kindleConnected ? 'Enviar al Kindle · USB' : 'Enviar al Kindle · Email'}
        </button>
      </div>
    </>
  )
}

function KindleCard({ drives }) {
  const d = drives && drives[0]
  const gb = d?.freeBytes ? (d.freeBytes / 1073741824).toFixed(1) + ' GB libres' : ''
  const usedPct = d?.totalBytes ? Math.round(((d.totalBytes - d.freeBytes) / d.totalBytes) * 100) : null
  return (
    <div className="kindle-card">
      <div className="kc-inner">
        <div className="kc-icon"><i /></div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="kc-name"><span className={`kc-dot ${d ? 'on' : 'off'}`} />{d ? `Kindle (${d.label})` : 'Kindle Paperwhite'}</div>
          <div className="kc-sub">{d ? `Conectado${gb ? ' · ' + gb : ''}` : 'No conectado · conéctalo por USB'}</div>
          {usedPct != null && <div className="kc-bar"><div style={{ width: usedPct + '%' }} /></div>}
        </div>
      </div>
    </div>
  )
}

const PHASE = { descargando: 'Descargando', convirtiendo: 'Convirtiendo', listo: 'Listo' }
function fmtSpeed(b) { if (!b) return ''; const mb = b / 1048576; return mb >= 1 ? mb.toFixed(1) + ' MB/s' : Math.max(1, Math.round(b / 1024)) + ' KB/s' }
function fmtEta(s) { if (!s || s <= 0) return ''; const t = Math.round(s); const m = Math.floor(t / 60); return m > 0 ? `${m}m ${t % 60}s` : `${t}s` }

function ProcessQueue({ jobs }) {
  const list = Object.values(jobs)
  return (
    <div className="process-queue">
      <div className="pq-head">
        <h3>Cola de proceso</h3>
        {list.length > 0 && <span className="pq-badge">{list.length}</span>}
      </div>
      <div className="pq-list">
        {list.length === 0 && <div className="pq-empty">Nada en proceso. Descarga un manga y aparecerá aquí.</div>}
        {list.map((j) => (
          <div key={j.id} className="queue-item">
            <div className="qi-head">
              <div className="qi-thumb" />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="qi-title" title={j.label}>{j.label || 'Tarea'}</div>
              </div>
              <span className={`qi-phase ${j.phase || ''}`}>{PHASE[j.phase] || j.phase}</span>
            </div>
            {j.phase !== 'listo' && (
              <div className="qi-prog">
                <div className="progress" style={{ flex: 1 }}>
                  <div className={`progress-bar ${j.percent == null ? 'indeterminate' : ''}`} style={j.percent != null ? { width: `${j.percent}%` } : undefined} />
                </div>
                {j.percent != null && <span className="qi-pct">{j.percent}%</span>}
              </div>
            )}
            {j.phase === 'descargando' && (j.speed || j.eta) && (
              <div className="qi-stats">{fmtSpeed(j.speed)}{j.eta ? ` · ${fmtEta(j.eta)} restante` : ''}</div>
            )}
          </div>
        ))}
      </div>
      <div className="pq-legend">
        <span><i style={{ background: 'var(--primary)' }} />Descarga</span>
        <span style={{ color: 'var(--bd3)' }}>→</span>
        <span><i style={{ background: 'var(--amber)' }} />Convierte</span>
        <span style={{ color: 'var(--bd3)' }}>→</span>
        <span><i style={{ background: 'var(--green)' }} />Kindle</span>
      </div>
    </div>
  )
}

