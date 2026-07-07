import React, { useEffect, useState, useCallback } from 'react'
import { useApp } from '../store.jsx'
import Cover from '../components/Cover.jsx'

// onVerTodos (opcional, móvil): las secciones muestran solo 9 títulos y un
// botón "Ver todos" que abre la lista completa en su propia página.
export default function Inicio({ onOpenManga, onVerTodos }) {
  const { toast } = useApp()
  const [progress, setProgress] = useState([])
  const [follows, setFollows] = useState([])
  const [popular, setPopular] = useState([])
  const [topRated, setTopRated] = useState([])
  const [loadingPop, setLoadingPop] = useState(true)
  const [checking, setChecking] = useState(false)

  const [saludo, setSaludo] = useState('')

  const load = useCallback(() => {
    window.api.track.progress().then(setProgress)
    window.api.track.follows().then(setFollows)
  }, [])

  // Móvil: saludo personalizado según hora y nombre del perfil.
  useEffect(() => {
    if (typeof onVerTodos !== 'function') return
    window.api.settings.get().then((s) => {
      const h = new Date().getHours()
      const momento = h < 12 ? 'Buenos días' : h < 20 ? 'Buenas tardes' : 'Buenas noches'
      setSaludo(s.userName ? `${momento}, ${s.userName}` : `${momento} — tu manga te espera`)
    }).catch(() => {})
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    load()
    window.api.manga.popular().then((p) => { setPopular(p); setLoadingPop(false) }).catch(() => setLoadingPop(false))
    // Sección opcional: solo si la plataforma expone topRated (móvil).
    window.api.manga.topRated?.().then(setTopRated).catch(() => {})
  }, [load])

  // Un objeto manga mínimo que openManga entiende (id, title, source, coverUrl).
  const asManga = (x) => ({ id: x.mangaId || x.id, title: x.title, source: x.source, coverUrl: x.coverUrl })

  async function checkNew() {
    setChecking(true)
    try {
      const { totalNew, follows } = await window.api.track.checkNew()
      setFollows(follows)
      toast(totalNew ? `${totalNew} capítulos nuevos en tus series.` : 'Tus series están al día.', totalNew ? 'success' : 'info', 6000)
    } catch (err) {
      toast('Error al buscar novedades: ' + err.message, 'error')
    } finally {
      setChecking(false)
    }
  }

  const hasAny = progress.length || follows.length
  const compact = typeof onVerTodos === 'function'
  const shown = (list) => compact ? list.slice(0, 9) : list

  return (
    <div className="page">
      <header className="page-head">
        <h1>Inicio</h1>
        <p className="muted">{compact && saludo ? saludo : 'Tu manga, al día'}</p>
      </header>

      {!hasAny && !loadingPop && (
        <div className="home-hero">
          <div className="home-hero-mark">読</div>
          <p>Aún no sigues ninguna serie. Busca un manga, ábrelo y pulsa <strong>☆ Seguir</strong> o <strong>▶ Leer</strong> — aquí aparecerán tus lecturas y novedades.</p>
        </div>
      )}

      {progress.length > 0 && (
        <section className="home-sec">
          <div className="home-sec-head"><h2>Seguir leyendo</h2></div>
          {compact && (() => {
            const p = progress[0]
            const pct = p.pages ? Math.round(((p.page + 1) / p.pages) * 100) : 0
            return (
              <button className="m-hero" onClick={() => onOpenManga(asManga(p), { chapterNum: p.chapterNum, page: p.page })}>
                <div className="m-hero-cover"><Cover url={p.coverUrl} alt={p.title} /></div>
                <div className="m-hero-info">
                  <div className="m-hero-title">{p.title}</div>
                  <div className="m-hero-sub">Cap. {p.chapterNum} · pág. {p.page + 1}/{p.pages || '?'}</div>
                  <div className="cont-bar"><div style={{ width: pct + '%' }} /></div>
                  <span className="m-hero-cta">▶ Continuar</span>
                </div>
              </button>
            )
          })()}
          <div className="cont-row">
            {(compact ? progress.slice(1) : progress).map((p) => {
              const pct = p.pages ? Math.round(((p.page + 1) / p.pages) * 100) : 0
              return (
                <button key={p.key} className="cont-card" onClick={() => onOpenManga(asManga(p), { chapterNum: p.chapterNum, page: p.page })}>
                  <div className="cont-cover"><Cover url={p.coverUrl} alt={p.title} /><span className="cont-play">▶</span></div>
                  <div className="cont-info">
                    <div className="cont-title" title={p.title}>{p.title}</div>
                    <div className="cont-sub">Cap. {p.chapterNum} · pág. {p.page + 1}/{p.pages || '?'}</div>
                    <div className="cont-bar"><div style={{ width: pct + '%' }} /></div>
                  </div>
                </button>
              )
            })}
          </div>
        </section>
      )}

      {follows.length > 0 && (
        <section className="home-sec">
          <div className="home-sec-head">
            <h2>Mis series</h2>
            <button className="btn small" onClick={checkNew} disabled={checking}>
              {checking ? 'Buscando…' : '↻ Buscar capítulos nuevos'}
            </button>
          </div>
          <div className="grid">
            {follows.map((f) => (
              <button key={f.key} className="card cover-card" onClick={() => onOpenManga(asManga(f))}>
                <div className="cover-wrap">
                  <Cover url={f.coverUrl} alt={f.title} />
                  {f.newCount > 0 && <span className="new-badge">{f.newCount} nuevo{f.newCount > 1 ? 's' : ''}</span>}
                </div>
                <div className="card-body"><div className="card-title" title={f.title}>{f.title}</div></div>
              </button>
            ))}
          </div>
        </section>
      )}

      <section className="home-sec">
        <div className="home-sec-head">
          <h2>Populares</h2>
          {compact && popular.length > 9 && (
            <button className="btn small" onClick={() => onVerTodos('Populares', popular)}>Ver todos ›</button>
          )}
        </div>
        {loadingPop ? (
          <div className="loading">Cargando populares…</div>
        ) : popular.length === 0 ? (
          <div className="empty">
            {compact
              ? 'No se pudieron cargar los populares. Si tu internet funciona, tu operador puede estar bloqueando la fuente: activa «DNS privado» (dns.google) en los Ajustes de Android. Más detalles en Perfil → Estado de la fuente.'
              : 'No se pudieron cargar los populares (revisa tu conexión).'}
          </div>
        ) : (
          <div className="grid">
            {shown(popular).map((m) => (
              <button key={m.id} className="card cover-card" onClick={() => onOpenManga(m)}>
                <div className="cover-wrap"><Cover url={m.coverUrl} alt={m.title} /></div>
                <div className="card-body">
                  <div className="card-title" title={m.title}>{m.title}</div>
                  {m.tags?.length > 0 && <div className="card-meta">{m.tags[0]}</div>}
                </div>
              </button>
            ))}
          </div>
        )}
      </section>

      {topRated.length > 0 && (
        <section className="home-sec">
          <div className="home-sec-head">
            <h2>Mejor valorados</h2>
            {compact && topRated.length > 9 && (
              <button className="btn small" onClick={() => onVerTodos('Mejor valorados', topRated)}>Ver todos ›</button>
            )}
          </div>
          <div className="grid">
            {shown(topRated).map((m) => (
              <button key={m.id} className="card cover-card" onClick={() => onOpenManga(m)}>
                <div className="cover-wrap"><Cover url={m.coverUrl} alt={m.title} /></div>
                <div className="card-body">
                  <div className="card-title" title={m.title}>{m.title}</div>
                  {m.tags?.length > 0 && <div className="card-meta">{m.tags[0]}</div>}
                </div>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}
