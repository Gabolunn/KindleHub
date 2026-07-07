import React, { useState, useEffect } from 'react'
import { useApp } from '@renderer/store.jsx'
import Cover from '@renderer/components/Cover.jsx'

export default function BuscarMobile({ onOpenManga }) {
  const { toast } = useApp()
  const [query, setQuery] = useState('')
  const [results, setResults] = useState([])
  const [loading, setLoading] = useState(false)
  const [searched, setSearched] = useState(false)
  const [tags, setTags] = useState([])
  const [selTag, setSelTag] = useState(null)

  useEffect(() => {
    window.api.manga.tags?.().then(setTags).catch(() => {})
  }, [])

  async function search(e) {
    e?.preventDefault()
    if (!query.trim()) return
    setSelTag(null)
    setLoading(true)
    setSearched(true)
    try {
      setResults(await window.api.manga.searchAll(query))
    } catch (err) {
      toast('Error buscando: ' + err.message, 'error')
    } finally {
      setLoading(false)
    }
  }

  // Explorar por género (populares del tag, vía MangaDex).
  async function browseTag(tag) {
    if (selTag?.id === tag.id) { setSelTag(null); setResults([]); setSearched(false); return }
    setSelTag(tag)
    setQuery('')
    setLoading(true)
    setSearched(true)
    try {
      setResults(await window.api.manga.byTag(tag.id))
    } catch (err) {
      toast('Error cargando el género: ' + err.message, 'error')
      setResults([])
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="page">
      <header className="page-head">
        <h1>Buscar</h1>
        <p className="muted">Manga en español</p>
      </header>

      <form className="searchbar" onSubmit={search}>
        <input placeholder="Nombre del manga…" value={query} onChange={(e) => setQuery(e.target.value)} />
        <button type="submit" className="btn primary" disabled={loading}>{loading ? '…' : 'Ir'}</button>
      </form>

      {tags.length > 0 && (
        <div className="m-chips">
          {tags.map((t) => (
            <button key={t.id} className={`chip ${selTag?.id === t.id ? 'on' : ''}`} onClick={() => browseTag(t)}>{t.name}</button>
          ))}
        </div>
      )}
      {selTag && !loading && <p className="m-chips-note">Los más populares de «{selTag.name}»</p>}

      {loading && <div className="loading">Buscando…</div>}
      {!loading && searched && results.length === 0 && <div className="empty">Sin resultados.</div>}

      <div className="grid">
        {results.map((m) => (
          <button key={m.id + m.source} className="card cover-card" onClick={() => onOpenManga(m)}>
            <div className="cover-wrap"><Cover url={m.coverUrl} alt={m.title} /></div>
            <div className="card-body">
              <div className="card-title" title={m.title}>{m.title}</div>
              {(m.status || m.year) && <div className="card-meta">{[m.year, m.status].filter(Boolean).join(' · ')}</div>}
            </div>
          </button>
        ))}
      </div>
    </div>
  )
}
