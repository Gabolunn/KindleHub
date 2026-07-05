import React, { useState } from 'react'
import { useApp } from '@renderer/store.jsx'
import Cover from '@renderer/components/Cover.jsx'

export default function BuscarMobile({ onOpenManga }) {
  const { toast } = useApp()
  const [query, setQuery] = useState('')
  const [results, setResults] = useState([])
  const [loading, setLoading] = useState(false)
  const [searched, setSearched] = useState(false)

  async function search(e) {
    e?.preventDefault()
    if (!query.trim()) return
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
