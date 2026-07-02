import React, { useEffect, useState, useCallback } from 'react'
import { useApp } from '../store.jsx'

const STATUS_LABEL = {
  descargado: { text: 'Descargado', cls: 'st-down' },
  convertido: { text: 'Convertido', cls: 'st-conv' },
  enviado: { text: 'Enviado', cls: 'st-sent' },
  error: { text: 'Error', cls: 'st-err' }
}

export default function Biblioteca() {
  const { toast, libraryVersion, usbDrives, tools, refreshUsb } = useApp()
  const [items, setItems] = useState([])
  const [filterType, setFilterType] = useState('todos')
  const [search, setSearch] = useState('')
  const [busy, setBusy] = useState(null) // id en proceso
  const [checking, setChecking] = useState(null) // serie buscando caps nuevos
  const [expanded, setExpanded] = useState(() => new Set())
  const kindleConnected = usbDrives && usbDrives.length > 0
  const previewerOk = tools?.previewer?.available

  function toggleGroup(key) {
    setExpanded((s) => {
      const n = new Set(s)
      n.has(key) ? n.delete(key) : n.add(key)
      return n
    })
  }

  const load = useCallback(async () => {
    const list = await window.api.library.list()
    setItems(list)
  }, [])

  useEffect(() => {
    load()
  }, [load, libraryVersion])

  const filtered = items.filter((it) => {
    if (filterType !== 'todos' && it.type !== filterType) return false
    if (search && !`${it.title} ${it.author}`.toLowerCase().includes(search.toLowerCase())) return false
    return true
  })

  const seriesName = (it) => it.title.split(' — Cap.')[0].trim()
  const chapNum = (it) => parseFloat((it.title.split('Cap.')[1] || '0')) || 0

  // Agrupa los capítulos de manga bajo su serie; libros/imports quedan sueltos.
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

  async function send(it) {
    setBusy(it.id)
    try {
      await window.api.library.send(it.id)
      toast(`"${it.title}" enviado a tu Kindle.`, 'success')
    } catch (err) {
      toast(`No se pudo enviar: ${err.message}`, 'error')
    } finally {
      setBusy(null)
    }
  }

  async function copyUsb(it) {
    setBusy(it.id)
    try {
      const r = await window.api.usb.copy(it.id)
      toast(`"${it.title}" copiado al Kindle (${r.drive}).`, 'success')
    } catch (err) {
      toast('USB: ' + err.message, 'error')
    } finally {
      setBusy(null)
    }
  }

  async function ver(it) {
    try {
      const r = await window.api.reader.open(it.id)
      if (r?.opened === 'external') toast('Abriendo con la app del sistema…', 'info')
    } catch (err) {
      toast('No se pudo abrir la vista previa: ' + err.message, 'error')
    }
  }

  async function preview(it) {
    try {
      await window.api.preview.item(it.id)
      toast('Abriendo en Kindle Previewer…', 'info')
    } catch (err) {
      toast(err.message, 'error')
    }
  }

  async function remove(it) {
    if (!confirm(`¿Eliminar "${it.title}" de la biblioteca?\n\n(También se borrarán los archivos del disco.)`)) return
    try {
      await window.api.library.remove(it.id, { deleteFiles: true })
      toast('Elemento eliminado.', 'info')
    } catch (err) {
      toast('Error al eliminar: ' + err.message, 'error')
    }
  }

  // Busca capítulos con número mayor al último descargado, probando todas las fuentes.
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
        } catch { /* siguiente fuente */ }
      }
      if (!found) { toast(`No encontré "${g.title}" en las fuentes.`, 'info'); return }

      const nuevos = found.chapters
        .filter((c) => { const n = parseFloat(c.chapter); return !isNaN(n) && n > maxCh })
        .sort((a, b) => parseFloat(a.chapter) - parseFloat(b.chapter))
      if (!nuevos.length) { toast(`"${g.title}" está al día (último: Cap. ${maxCh}).`, 'success'); return }

      if (!confirm(`Hay ${nuevos.length} capítulos nuevos de "${g.title}" (Cap. ${nuevos[0].chapter} → ${nuevos[nuevos.length - 1].chapter}).\n\n¿Descargarlos ahora?`)) return
      toast(`Descargando ${nuevos.length} capítulos nuevos…`, 'info')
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
        } catch { /* seguir con el resto */ }
      }
      toast(`"${g.title}": ${ok} de ${nuevos.length} capítulos nuevos descargados.`, ok ? 'success' : 'error', 7000)
    } catch (err) {
      toast('Error buscando capítulos nuevos: ' + err.message, 'error')
    } finally {
      setChecking(null)
    }
  }

  async function removeSeries(g) {
    if (!confirm(`¿Eliminar la serie "${g.title}" completa (${g.items.length} capítulos)?\n\nSe borrarán también los archivos del disco.`)) return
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
        <div className="lib-type" title={it.type === 'manga' ? 'Manga' : 'Libro'}>{it.type === 'manga' ? 'M' : 'L'}</div>
        <div className="lib-main">
          <div className="lib-title" title={it.title}>{it.title}</div>
          <div className="lib-sub">
            {it.author ? `${it.author} · ` : ''}{it.source} · {(it.format || '').toUpperCase()}
          </div>
          {it.error && <div className="lib-error">{it.error}</div>}
        </div>
        <span className={`status ${st.cls}`}>{st.text}</span>
        <div className="lib-actions">
          <button className="btn small primary" onClick={() => ver(it)} title="Ver dentro de la app">Ver</button>
          {kindleConnected && (
            <button className="btn small" disabled={busy === it.id} onClick={() => copyUsb(it)} title="Copiar al Kindle por USB">
              {busy === it.id ? '…' : 'USB'}
            </button>
          )}
          <button className="btn small" disabled={busy === it.id} onClick={() => send(it)} title="Enviar por email al Kindle">
            {busy === it.id ? 'Enviando…' : 'Email'}
          </button>
          {previewerOk && (
            <button className="btn small ghost" onClick={() => preview(it)} title="Previsualizar en Kindle Previewer">Vista</button>
          )}
          <button className="btn small ghost" onClick={() => window.api.library.openFolder(it.id)} title="Abrir carpeta">Carpeta</button>
          <button className="btn small ghost danger" onClick={() => remove(it)} title="Eliminar">✕</button>
        </div>
      </div>
    )
  }

  return (
    <div className="page">
      <header className="page-head">
        <h1>Biblioteca</h1>
        <p className="muted">Todo lo descargado e importado, listo para tu Kindle.</p>
      </header>

      <div className="lib-controls">
        <div className="tabs">
          {['todos', 'manga', 'libro'].map((t) => (
            <button key={t} className={`tab ${filterType === t ? 'active' : ''}`} onClick={() => setFilterType(t)}>
              {t === 'todos' ? 'Todos' : t === 'manga' ? 'Manga' : 'Libros'}
            </button>
          ))}
        </div>
        <input
          className="lib-search"
          type="text"
          placeholder="Filtrar por título o autor…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      <div className="usb-bar">
        {kindleConnected ? (
          <span className="usb-on">Kindle conectado: {usbDrives.map((d) => d.label).join(', ')}</span>
        ) : (
          <span className="usb-off">Conecta tu Kindle por USB para copiar directamente</span>
        )}
        <button className="btn small ghost" onClick={refreshUsb}>Actualizar</button>
      </div>

      {filtered.length === 0 ? (
        <div className="empty">Tu biblioteca está vacía. Descarga manga o libros, o usa la carpeta de importación.</div>
      ) : (
        <div className="lib-list">
          {groups.map((g) => {
            if (g.items.length === 1) return LibRow(g.items[0])
            const open = expanded.has(g.key)
            const sent = g.items.filter((i) => i.status === 'enviado').length
            return (
              <div key={g.key} className="series-group">
                <div className="series-head" onClick={() => toggleGroup(g.key)}>
                  <span className="series-chevron">{open ? '▾' : '▸'}</span>
                  <span className="lib-type" title={g.type === 'manga' ? 'Manga' : 'Libro'}>{g.type === 'manga' ? 'M' : 'L'}</span>
                  <span className="series-title">{g.title}</span>
                  <span className="series-count">{g.items.length} caps{sent ? ` · ${sent} enviados` : ''}</span>
                  {g.type === 'manga' && (
                    <button
                      className="btn small ghost"
                      disabled={checking === g.key}
                      onClick={(e) => { e.stopPropagation(); checkNewChapters(g) }}
                      title="Buscar capítulos nuevos en las fuentes"
                    >
                      {checking === g.key ? 'Buscando…' : '¿Nuevos?'}
                    </button>
                  )}
                  <button className="btn small ghost danger" onClick={(e) => { e.stopPropagation(); removeSeries(g) }} title="Eliminar serie">✕</button>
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
