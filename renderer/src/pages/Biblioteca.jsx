import React, { useEffect, useState, useCallback } from 'react'
import { useApp } from '../store.jsx'

const STATUS_LABEL = {
  descargado: { text: 'Descargado', cls: 'st-down' },
  convertido: { text: 'Convertido', cls: 'st-conv' },
  error: { text: 'Error', cls: 'st-err' }
}

export default function Biblioteca() {
  const { toast, libraryVersion } = useApp()
  const [items, setItems] = useState([])
  const [search, setSearch] = useState('')
  const [checking, setChecking] = useState(null)
  const [expanded, setExpanded] = useState(() => new Set())

  function toggleGroup(key) {
    setExpanded((s) => {
      const n = new Set(s)
      n.has(key) ? n.delete(key) : n.add(key)
      return n
    })
  }

  const load = useCallback(async () => {
    setItems(await window.api.library.list())
  }, [])

  useEffect(() => {
    load()
  }, [load, libraryVersion])

  const filtered = items.filter((it) =>
    !search || `${it.title} ${it.author}`.toLowerCase().includes(search.toLowerCase())
  )

  const seriesName = (it) => it.title.split(' — Cap.')[0].trim()
  const chapNum = (it) => parseFloat((it.title.split('Cap.')[1] || '0')) || 0

  const groups = []
  const gmap = new Map()
  for (const it of filtered) {
    const isSeries = it.type === 'manga' && / — Cap\./.test(it.title)
    const key = isSeries ? 'm:' + seriesName(it) : 'i:' + it.id
    if (!gmap.has(key)) {
      const g = { key, title: isSeries ? seriesName(it) : it.title, type: it.type, items: [] }
      gmap.set(key, g)
      groups.push(g)
    }
    gmap.get(key).items.push(it)
  }
  for (const g of groups) if (g.items.length > 1) g.items.sort((a, b) => chapNum(a) - chapNum(b))

  async function ver(it) {
    try {
      const r = await window.api.reader.open(it.id)
      if (r?.opened === 'external') toast('Abriendo con la app del sistema…', 'info')
    } catch (err) {
      toast('No se pudo abrir: ' + err.message, 'error')
    }
  }

  async function remove(it) {
    if (!confirm(`¿Eliminar "${it.title}"?\n\nTambién se borrarán los archivos del disco.`)) return
    try {
      await window.api.library.remove(it.id, { deleteFiles: true })
      toast('Elemento eliminado.', 'info')
    } catch (err) {
      toast('Error al eliminar: ' + err.message, 'error')
    }
  }

  const norm = (t) => (t || '').toLowerCase().replace(/[^a-z0-9]/g, '')
  async function checkNewChapters(g) {
    setChecking(g.key)
    try {
      const maxCh = Math.max(...g.items.map(chapNum))
      const sources = await window.api.manga.sources()
      let found = null
      for (const src of sources) {
        try {
          const res = await window.api.manga.search(g.title, src.id)
          const match =
            res.find((r) => norm(r.title) === norm(g.title)) ||
            res.find((r) => norm(r.title).includes(norm(g.title)) || norm(g.title).includes(norm(r.title)))
          if (!match) continue
          const chapters = await window.api.manga.chapters(match.id, { source: src.id, languages: ['es-la', 'es', 'en'] })
          if (chapters.length) { found = { chapters, coverUrl: match.coverUrl }; break }
        } catch { /* siguiente */ }
      }
      if (!found) { toast(`No encontré "${g.title}" en las fuentes.`, 'info'); return }

      const nuevos = found.chapters
        .filter((c) => { const n = parseFloat(c.chapter); return !isNaN(n) && n > maxCh })
        .sort((a, b) => parseFloat(a.chapter) - parseFloat(b.chapter))
      if (!nuevos.length) { toast(`"${g.title}" está al día (último: Cap. ${maxCh}).`, 'success'); return }

      if (!confirm(`Hay ${nuevos.length} capítulos nuevos. ¿Descargarlos?`)) return
      let ok = 0
      for (const ch of nuevos) {
        try {
          await window.api.manga.download({
            chapterId: ch.id,
            source: ch.source,
            mangaTitle: g.title,
            chapterNumber: ch.chapter,
            chapterLang: ch.language,
            pages: ch.pages,
            coverUrl: found.coverUrl || ''
          })
          ok++
        } catch { /* seguir */ }
      }
      toast(`${ok} de ${nuevos.length} capítulos descargados.`, ok ? 'success' : 'error', 7000)
    } catch (err) {
      toast('Error: ' + err.message, 'error')
    } finally {
      setChecking(null)
    }
  }

  async function removeSeries(g) {
    if (!confirm(`¿Eliminar "${g.title}" (${g.items.length} capítulos)?`)) return
    try {
      for (const it of g.items) await window.api.library.remove(it.id, { deleteFiles: true })
      toast(`Serie "${g.title}" eliminada.`, 'info')
    } catch (err) {
      toast('Error al eliminar: ' + err.message, 'error')
    }
  }

  function LibRow(it) {
    const st = STATUS_LABEL[it.status] || STATUS_LABEL.descargado
    return (
      <div key={it.id} className="lib-row">
        <div className="lib-type" title="Manga">M</div>
        <div className="lib-main">
          <div className="lib-title" title={it.title}>{it.title}</div>
          <div className="lib-sub">{it.source} · {(it.format || '').toUpperCase()}</div>
          {it.error && <div className="lib-error">{it.error}</div>}
        </div>
        <span className={`status ${st.cls}`}>{st.text}</span>
        <div className="lib-actions">
          <button className="btn small primary" onClick={() => ver(it)}>Ver</button>
          <button className="btn small ghost" onClick={() => window.api.library.openFolder(it.id)}>Carpeta</button>
          <button className="btn small ghost danger" onClick={() => remove(it)}>✕</button>
        </div>
      </div>
    )
  }

  return (
    <div className="page">
      <header className="page-head">
        <h1>Biblioteca</h1>
        <p className="muted">Capítulos descargados en tu carpeta local.</p>
      </header>

      <div className="lib-controls">
        <input
          className="lib-search"
          type="text"
          placeholder="Filtrar por título…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {filtered.length === 0 ? (
        <div className="empty">Tu biblioteca está vacía. Descarga capítulos desde Manga.</div>
      ) : (
        <div className="lib-list">
          {groups.map((g) => {
            if (g.items.length === 1) return LibRow(g.items[0])
            const open = expanded.has(g.key)
            return (
              <div key={g.key} className="series-group">
                <div className="series-head" onClick={() => toggleGroup(g.key)}>
                  <span className="series-chevron">{open ? '▾' : '▸'}</span>
                  <span className="lib-type">M</span>
                  <span className="series-title">{g.title}</span>
                  <span className="series-count">{g.items.length} caps</span>
                  <button
                    className="btn small ghost"
                    disabled={checking === g.key}
                    onClick={(e) => { e.stopPropagation(); checkNewChapters(g) }}
                  >
                    {checking === g.key ? 'Buscando…' : '¿Nuevos?'}
                  </button>
                  <button className="btn small ghost danger" onClick={(e) => { e.stopPropagation(); removeSeries(g) }}>✕</button>
                </div>
                {open && <div className="series-items">{g.items.map((it) => LibRow(it))}</div>}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
