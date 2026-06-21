import React, { useState } from 'react'
import { useApp } from '../store.jsx'

const SOURCES = [
  {
    id: 'standardebooks',
    label: 'Standard Ebooks',
    desc: 'Clásicos seleccionados y formateados con cuidado. EPUB + AZW3 para Kindle.',
    hint: 'Cervantes, Poe, Dostoievski, Dickens, Kafka, Tolstói…'
  },
  {
    id: 'gutenberg',
    label: 'Project Gutenberg',
    desc: 'La biblioteca de dominio público más grande del mundo.',
    hint: 'Quijote, Hamlet, Moby Dick, Iliada, Odisea…'
  },
  {
    id: 'openlibrary',
    label: 'Open Library',
    desc: 'Catálogo ampliado. Algunos libros tienen descarga directa.',
    hint: 'H.G. Wells, Jules Verne, Jack London, Oscar Wilde…'
  }
]

export default function Libros() {
  const { toast } = useApp()
  const [source, setSource] = useState('standardebooks')
  const [query, setQuery] = useState('')
  const [results, setResults] = useState([])
  const [loading, setLoading] = useState(false)
  const [searched, setSearched] = useState(false)

  const activeSrc = SOURCES.find((s) => s.id === source)

  async function search(e) {
    e?.preventDefault()
    if (!query.trim()) return
    setLoading(true)
    setSearched(true)
    try {
      let res
      if (source === 'gutenberg') res = await window.api.books.searchGutenberg(query)
      else if (source === 'openlibrary') res = await window.api.books.searchOpenLibrary(query)
      else res = await window.api.books.searchStandardEbooks(query)
      setResults(res)
    } catch (err) {
      toast('Error en la búsqueda: ' + err.message, 'error')
    } finally {
      setLoading(false)
    }
  }

  async function download(item, format) {
    toast(`Descargando "${item.title}"…`, 'info')
    try {
      const payload =
        item.source === 'Open Library'
          ? { id: item.id, title: item.title, author: item.author, source: item.source, coverUrl: item.coverUrl, ia: item.ia, format }
          : { id: item.id, title: item.title, author: item.author, source: item.source, coverUrl: item.coverUrl, url: item.downloads[format], format }
      const { warning } = await window.api.books.download(payload)
      if (warning) toast(`"${item.title}" descargado, sin convertir: ${warning}`, 'error')
      else toast(`"${item.title}" listo en tu biblioteca.`, 'success')
    } catch (err) {
      toast(`Error descargando "${item.title}": ${err.message}`, 'error')
    }
  }

  function changeSource(s) {
    setSource(s)
    setResults([])
    setSearched(false)
  }

  return (
    <div className="page">
      <header className="page-head">
        <h1>Libros</h1>
        <p className="muted">Descarga clásicos en dominio público y envíalos a tu Kindle.</p>
      </header>

      <div className="books-notice">
        <span className="notice-icon">ℹ️</span>
        <span>
          Estas fuentes contienen libros <strong>de dominio público</strong> (autores clásicos). Libros modernos con derechos de
          autor —Harry Potter, Game of Thrones, etc.— no pueden descargarse gratis de forma legal.
        </span>
      </div>

      <div className="tabs">
        {SOURCES.map((s) => (
          <button key={s.id} className={`tab ${source === s.id ? 'active' : ''}`} onClick={() => changeSource(s.id)}>
            {s.label}
          </button>
        ))}
      </div>

      {activeSrc && (
        <p className="src-hint muted">
          {activeSrc.desc} &mdash; <em>Prueba: {activeSrc.hint}</em>
        </p>
      )}

      <form className="searchbar" onSubmit={search}>
        <input
          type="text"
          placeholder="Buscar por título o autor…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <button type="submit" className="btn primary" disabled={loading}>
          {loading ? 'Buscando…' : 'Buscar'}
        </button>
      </form>

      {loading && <div className="loading">Cargando resultados…</div>}

      {!loading && searched && results.length === 0 && (
        <div className="empty-books">
          <p>No se encontraron resultados para <strong>"{query}"</strong>.</p>
          <p className="muted">
            Recuerda que solo hay libros clásicos (más de ~70 años). Prueba con:
            <br />
            <em>{activeSrc?.hint}</em>
          </p>
        </div>
      )}

      <div className="grid">
        {results.map((b) => (
          <div key={b.id} className="card book">
            <Cover url={b.coverUrl} alt={b.title} />
            <div className="card-body">
              <div className="card-title" title={b.title}>{b.title}</div>
              <div className="card-meta" title={b.author}>{b.author || 'Autor desconocido'}</div>
              <div className="card-actions">
                {b.source === 'Standard Ebooks' && (
                  <>
                    {b.downloads?.epub && (
                      <button className="btn small primary" onClick={() => download(b, 'epub')}>EPUB</button>
                    )}
                    {b.downloads?.azw3 && (
                      <button className="btn small" onClick={() => download(b, 'azw3')}>AZW3 Kindle</button>
                    )}
                  </>
                )}
                {b.source === 'Project Gutenberg' && (
                  <>
                    {b.downloads?.epub && (
                      <button className="btn small primary" onClick={() => download(b, 'epub')}>EPUB</button>
                    )}
                    {b.downloads?.pdf && (
                      <button className="btn small" onClick={() => download(b, 'pdf')}>PDF</button>
                    )}
                    {!b.downloads?.epub && !b.downloads?.pdf && b.downloads?.txt && (
                      <button className="btn small primary" onClick={() => download(b, 'txt')}>TXT</button>
                    )}
                  </>
                )}
                {b.source === 'Open Library' && (
                  b.downloadable ? (
                    <>
                      <button className="btn small primary" onClick={() => download(b, 'epub')}>EPUB</button>
                      <button className="btn small" onClick={() => download(b, 'pdf')}>PDF</button>
                    </>
                  ) : (
                    <a className="btn small ghost" href={b.readUrl} target="_blank" rel="noreferrer">
                      Ver en Open Library
                    </a>
                  )
                )}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

function Cover({ url, alt }) {
  const [err, setErr] = useState(false)
  if (!url || err) return <div className="cover placeholder">📖</div>
  return <img className="cover" src={url} alt={alt} onError={() => setErr(true)} />
}
