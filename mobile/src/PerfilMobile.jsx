import React, { useState, useEffect, useCallback } from 'react'
import { Browser } from '@capacitor/browser'
import { useApp } from '@renderer/store.jsx'
import Cover from '@renderer/components/Cover.jsx'
import { AboutSections } from './AboutMobile.jsx'

// Página del proyecto (descargas, novedades y enlaces de apoyo al desarrollo).
const PROJECT_URL = 'https://gabolunn.github.io/Tinta-Manga/'

const fmtBytes = (n) => n >= 1e9 ? (n / 1e9).toFixed(1) + ' GB' : n >= 1e6 ? (n / 1e6).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' kB'
export function timeAgo(ts) {
  const s = Math.max(0, (Date.now() - ts) / 1000)
  if (s < 3600) return `hace ${Math.max(1, Math.floor(s / 60))} min`
  if (s < 86400) return `hace ${Math.floor(s / 3600)} h`
  const d = Math.floor(s / 86400)
  return d === 1 ? 'ayer' : `hace ${d} días`
}

export function applyTheme(theme) {
  document.documentElement.classList.toggle('amoled', theme === 'amoled')
}

/** Pestaña Perfil: tu identidad local, actividad, descargas y ajustes. */
export default function PerfilMobile({ onOpenManga, onVerHistorial, onVerLegal, initialAuthMode }) {
  const { toast } = useApp()
  const [settings, setSettings] = useState(null)
  const [editingName, setEditingName] = useState(false)
  const [nameDraft, setNameDraft] = useState('')
  const [follows, setFollows] = useState([])
  const [progress, setProgress] = useState([])
  const [readCount, setReadCount] = useState(0)
  const [downloads, setDownloads] = useState([])
  const [history, setHistory] = useState([])
  const [mdx, setMdx] = useState(null) // null=probando, true/false
  const [account, setAccount] = useState(null)
  const [authMode, setAuthMode] = useState('in') // 'in' | 'up'
  const [authName, setAuthName] = useState('')
  const [authEmail, setAuthEmail] = useState('')
  const [authPass, setAuthPass] = useState('')
  const [authPass2, setAuthPass2] = useState('')
  const [showPass, setShowPass] = useState(false)
  const [authBusy, setAuthBusy] = useState(false)
  const [syncing, setSyncing] = useState(false)

  // La bienvenida puede pedir que se abra directo en "Crear cuenta" o "Iniciar sesión".
  useEffect(() => {
    if (initialAuthMode === 'up' || initialAuthMode === 'in') setAuthMode(initialAuthMode)
  }, [initialAuthMode])

  const load = useCallback(() => {
    window.api.settings.get().then(setSettings)
    window.api.account?.current().then(setAccount)
    window.api.track.follows().then(setFollows)
    window.api.track.history?.().then(setHistory).catch(() => {})
    window.api.track.progress().then((p) => {
      setProgress(p)
      // capítulos leídos: suma de todos los readSet
      Promise.all(p.map((x) => window.api.track.readSet(x.title)))
        .then((sets) => setReadCount(sets.reduce((acc, s) => acc + Object.keys(s).length, 0)))
        .catch(() => {})
    })
    window.api.downloads?.list().then(setDownloads).catch(() => {})
    window.api.system.probeMangadex?.().then((r) => setMdx(!!r.ok)).catch(() => setMdx(false))
  }, [])
  useEffect(() => { load() }, [load])

  async function patch(p) {
    const next = await window.api.settings.set(p)
    setSettings(next)
    if ('theme' in p) applyTheme(next.theme)
  }

  async function doExport() {
    try { await window.api.backup.export() }
    catch (err) { toast('No se pudo exportar: ' + err.message, 'error') }
  }

  function doImport(e) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    const reader = new FileReader()
    reader.onload = async () => {
      try {
        const at = await window.api.backup.import(String(reader.result))
        toast(`Copia restaurada${at ? ' (' + new Date(at).toLocaleDateString() + ')' : ''}. Reiniciando…`, 'success')
        setTimeout(() => window.location.reload(), 1200)
      } catch (err) { toast('No se pudo restaurar: ' + err.message, 'error') }
    }
    reader.readAsText(file)
  }

  async function saveName() {
    await patch({ userName: nameDraft.trim() })
    setEditingName(false)
  }

  async function removeDl(chapterId) {
    await window.api.downloads.remove(chapterId)
    window.api.downloads.list().then(setDownloads)
  }

  async function submitAuth() {
    const email = authEmail.trim().toLowerCase()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) { toast('Escribe un correo válido.', 'info'); return }
    if (authPass.length < 8) { toast('La contraseña debe tener al menos 8 caracteres.', 'info'); return }
    if (authMode === 'up' && authPass !== authPass2) { toast('Las contraseñas no coinciden.', 'info'); return }
    setAuthBusy(true)
    try {
      const u = authMode === 'up'
        ? await window.api.account.signUp(authName.trim() || settings.userName || 'Lector/a', email, authPass)
        : await window.api.account.signIn(email, authPass)
      setAccount(u)
      window.__setAccount?.(u)
      setAuthPass(''); setAuthPass2('')
      toast(authMode === 'up' ? 'Cuenta creada y datos sincronizados.' : 'Sesión iniciada y datos sincronizados.', 'success')
      load()
    } catch (err) {
      toast(err.message === 'SESION_CADUCADA' ? 'La sesión caducó; inicia sesión de nuevo.' : err.message, 'error')
    } finally { setAuthBusy(false) }
  }

  async function doSyncNow() {
    setSyncing(true)
    try { await window.api.account.syncNow(); toast('Sincronizado.', 'success'); load() }
    catch (err) { toast('Error al sincronizar: ' + err.message, 'error') }
    finally { setSyncing(false) }
  }

  async function doSignOut() {
    await window.api.account.signOut()
    setAccount(null)
    window.__setAccount?.(null)
    toast('Sesión cerrada. Tus datos siguen guardados en este dispositivo.', 'info')
    load()
  }

  async function doDeleteAccount() {
    if (!window.confirm('¿Eliminar tu cuenta? Se borran tus datos guardados en la nube y se cierra la sesión. Los datos locales de este teléfono se conservan.')) return
    try {
      await window.api.account.deleteAccount()
      setAccount(null)
      window.__setAccount?.(null)
      toast('Datos de la nube eliminados.', 'success')
      load()
    } catch (err) { toast('Error: ' + err.message, 'error') }
  }

  if (!settings) return <div className="page"><div className="loading">Cargando perfil…</div></div>

  const name = settings.userName || 'Lector/a'
  const initial = (settings.userName || '読')[0].toUpperCase()

  return (
    <div className="page m-perfil">
      {/* Cabecera de perfil */}
      <div className="m-perfil-head">
        <div className="m-avatar">{initial}</div>
        <div className="m-perfil-id">
          {editingName ? (
            <div className="m-name-edit">
              <input
                className="m-ch-filter" value={nameDraft} maxLength={24} autoFocus
                placeholder="Tu nombre" onChange={(e) => setNameDraft(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && saveName()}
              />
              <button className="rd-btn" onClick={saveName}>OK</button>
            </div>
          ) : (
            <h1 onClick={() => { setNameDraft(settings.userName); setEditingName(true) }}>
              {name} <span className="m-name-pen">✎</span>
            </h1>
          )}
          <p className="m-perfil-sub">Tu lectura vive solo en este dispositivo</p>
        </div>
      </div>

      {/* Estadísticas */}
      <div className="m-pstats">
        <div className="m-pstat"><div className="v">{follows.length}</div><div className="l">Siguiendo</div></div>
        <div className="m-pstat"><div className="v">{progress.length}</div><div className="l">Leyendo</div></div>
        <div className="m-pstat"><div className="v accent">{readCount}</div><div className="l">Caps. leídos</div></div>
      </div>

      {/* Cuenta */}
      <section className="m-perfil-sec">
        <h2>Cuenta</h2>
        {account ? (
          <>
            <div className="m-set-row">
              <div className="m-set-info">
                <div className="m-set-name">{account.email}</div>
                <div className="m-set-desc">Historial, leídos y series seguidas sincronizados en la nube.</div>
              </div>
              <button className="rd-btn" disabled={syncing} onClick={doSyncNow}>{syncing ? '…' : '⇅ Sync'}</button>
            </div>
            <div className="m-acc-actions">
              <button className="rd-btn" onClick={doSignOut}>Cerrar sesión</button>
              <button className="rd-btn m-danger" onClick={doDeleteAccount}>Eliminar cuenta</button>
            </div>
          </>
        ) : (
          <div className="m-auth">
            <p className="m-set-desc">Crea una cuenta gratis para guardar tu historial, capítulos leídos y series seguidas en la nube, y recuperarlos en cualquier dispositivo.</p>
            <div className="m-auth-tabs">
              <button className={`chip ${authMode === 'in' ? 'on' : ''}`} onClick={() => setAuthMode('in')}>Iniciar sesión</button>
              <button className={`chip ${authMode === 'up' ? 'on' : ''}`} onClick={() => setAuthMode('up')}>Crear cuenta</button>
            </div>
            {authMode === 'up' && (
              <input className="m-ch-filter" placeholder="Tu nombre" maxLength={24} value={authName} onChange={(e) => setAuthName(e.target.value)} />
            )}
            <input className="m-ch-filter" type="email" placeholder="Correo" autoCapitalize="none" autoComplete="email" value={authEmail} onChange={(e) => setAuthEmail(e.target.value)} />
            <div className="m-pass-row">
              <input className="m-ch-filter" type={showPass ? 'text' : 'password'} placeholder="Contraseña (mínimo 8)" autoComplete={authMode === 'up' ? 'new-password' : 'current-password'} value={authPass} onChange={(e) => setAuthPass(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && authMode === 'in' && submitAuth()} />
              <button className="rd-btn" onClick={() => setShowPass((v) => !v)} title="Mostrar/ocultar">{showPass ? '🙈' : '👁'}</button>
            </div>
            {authMode === 'up' && (
              <input className="m-ch-filter" type={showPass ? 'text' : 'password'} placeholder="Repite la contraseña" autoComplete="new-password" value={authPass2} onChange={(e) => setAuthPass2(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && submitAuth()} />
            )}
            <button className="btn primary m-auth-submit" disabled={authBusy} onClick={submitAuth}>
              {authBusy ? 'Conectando…' : authMode === 'up' ? 'Crear cuenta' : 'Entrar'}
            </button>
            <p className="m-auth-legal">Al crear una cuenta aceptas los <button className="m-link" onClick={() => onVerLegal?.('terminos')}>términos</button> y la <button className="m-link" onClick={() => onVerLegal?.('privacidad')}>política de privacidad</button>.</p>
          </div>
        )}
      </section>

      {/* Actividad reciente (historial) */}
      {(history.length > 0 || progress.length > 0) && (
        <section className="m-perfil-sec">
          <h2>
            Actividad reciente
            {history.length > 5 && <button className="btn small m-sec-btn" onClick={onVerHistorial}>Ver todo ›</button>}
          </h2>
          {(history.length ? history.slice(0, 5) : progress.slice(0, 5)).map((p) => (
            <button key={p.key + '-' + p.chapterNum} className="m-hist-row" onClick={() => onOpenManga({ id: p.mangaId, title: p.title, source: p.source, coverUrl: p.coverUrl }, { chapterNum: p.chapterNum, page: p.page })}>
              <div className="m-hist-cover"><Cover url={p.coverUrl} alt={p.title} /></div>
              <div className="m-hist-info">
                <div className="m-hist-title">{p.title}</div>
                <div className="m-hist-sub">Cap. {p.chapterNum} · pág. {(p.page || 0) + 1} · {timeAgo(p.at || p.updatedAt)}</div>
              </div>
              <span className="m-ch-go">▶</span>
            </button>
          ))}
        </section>
      )}

      {/* Descargas */}
      <section className="m-perfil-sec">
        <h2>Descargas {downloads.length > 0 && <span className="m-sec-note">{fmtBytes(downloads.reduce((a, g) => a + g.bytes, 0))}</span>}</h2>
        {downloads.length === 0 && <p className="m-empty-line">Nada descargado aún. Usa el botón ⬇ junto a cada capítulo para leer sin conexión.</p>}
        {downloads.map((g) => (
          <div key={g.mangaKey} className="m-dl-group">
            <div className="m-hist-row as-head">
              <div className="m-hist-cover"><Cover url={g.coverUrl} alt={g.title} /></div>
              <div className="m-hist-info">
                <div className="m-hist-title">{g.title}</div>
                <div className="m-hist-sub">{g.chapters.length} capítulo{g.chapters.length > 1 ? 's' : ''} · {fmtBytes(g.bytes)}</div>
              </div>
            </div>
            <div className="m-dl-chips">
              {g.chapters.map((c) => (
                <span key={c.chapterId} className="chip dl">
                  Cap. {c.chapter}
                  <button className="m-dl-x" title="Borrar descarga" onClick={() => removeDl(c.chapterId)}>✕</button>
                </span>
              ))}
            </div>
          </div>
        ))}
      </section>

      {/* Ajustes */}
      <section className="m-perfil-sec">
        <h2>Ajustes</h2>

        <div className="m-set-row">
          <div className="m-set-info">
            <div className="m-set-name">Idioma del contenido</div>
            <div className="m-set-desc">Se prioriza este idioma; si no está, se usa el otro con aviso.</div>
          </div>
          <div className="m-set-ctrl">
            <button className={`chip ${settings.lang !== 'en' ? 'on' : ''}`} onClick={() => patch({ lang: 'es' })}>ES</button>
            <button className={`chip ${settings.lang === 'en' ? 'on' : ''}`} onClick={() => patch({ lang: 'en' })}>EN</button>
          </div>
        </div>

        <div className="m-set-row">
          <div className="m-set-info">
            <div className="m-set-name">Tema</div>
            <div className="m-set-desc">Negro AMOLED ahorra batería en pantallas OLED.</div>
          </div>
          <div className="m-set-ctrl">
            <button className={`chip ${settings.theme !== 'amoled' ? 'on' : ''}`} onClick={() => patch({ theme: 'tinta' })}>Tinta</button>
            <button className={`chip ${settings.theme === 'amoled' ? 'on' : ''}`} onClick={() => patch({ theme: 'amoled' })}>AMOLED</button>
          </div>
        </div>

        <div className="m-set-row">
          <div className="m-set-info">
            <div className="m-set-name">Ahorro de datos</div>
            <div className="m-set-desc">Páginas más comprimidas en la fuente principal.</div>
          </div>
          <button className={`m-toggle ${settings.dataSaver ? 'on' : ''}`} onClick={() => patch({ dataSaver: !settings.dataSaver })}><span /></button>
        </div>

        <div className="m-set-row">
          <div className="m-set-info">
            <div className="m-set-name">Copia de seguridad</div>
            <div className="m-set-desc">Exporta tus series, progreso y ajustes a un archivo (Drive, correo…) y restáuralo en cualquier dispositivo. Las descargas no se incluyen.</div>
          </div>
          <div className="m-set-ctrl">
            <button className="rd-btn" onClick={doExport}>Exportar</button>
            <label className="rd-btn m-import-btn">
              Importar
              <input type="file" accept="application/json,.json" onChange={doImport} hidden />
            </label>
          </div>
        </div>

        <div className="m-set-row">
          <div className="m-set-info">
            <div className="m-set-name">Pantalla encendida al leer</div>
            <div className="m-set-desc">Evita que se apague la pantalla en el lector.</div>
          </div>
          <button className={`m-toggle ${settings.keepAwake ? 'on' : ''}`} onClick={() => patch({ keepAwake: !settings.keepAwake })}><span /></button>
        </div>

        <div className="m-set-row">
          <div className="m-set-info">
            <div className="m-set-name">Contenido +18</div>
            <div className="m-set-desc">{account ? 'Incluye contenido adulto en búsquedas y géneros. Solo para mayores de 18 años.' : 'Requiere una cuenta con sesión iniciada.'}</div>
          </div>
          <button
            className={`m-toggle ${settings.adultContent ? 'on' : ''} ${!account ? 'locked' : ''}`}
            onClick={async () => {
              if (!account) { toast('Crea una cuenta o inicia sesión para activar el contenido +18.', 'info'); return }
              await patch({ adultContent: !settings.adultContent })
            }}
          ><span /></button>
        </div>

        <div className="m-set-row">
          <div className="m-set-info">
            <div className="m-set-name">Estado de la fuente principal</div>
            <div className="m-set-desc">
              {mdx === null ? 'Comprobando…'
                : mdx ? 'Conectada correctamente.'
                : 'Sin conexión con la fuente principal. Si tu internet funciona, tu operador puede estar bloqueándola: activa «DNS privado» con dns.google en los Ajustes de Android (Red e Internet → DNS privado).'}
            </div>
          </div>
          <span className={`m-src-dot ${mdx === null ? '' : mdx ? 'ok' : 'bad'}`} />
        </div>

        <div className="m-set-row">
          <div className="m-set-info">
            <div className="m-set-name">Buscar capítulos nuevos</div>
            <div className="m-set-desc">Revisa todas tus series seguidas ahora.</div>
          </div>
          <button className="rd-btn" onClick={async () => {
            try {
              const { totalNew } = await window.api.track.checkNew()
              toast(totalNew ? `${totalNew} capítulos nuevos.` : 'Tus series están al día.', totalNew ? 'success' : 'info')
              load()
            } catch (err) { toast('Error: ' + err.message, 'error') }
          }}>↻</button>
        </div>
      </section>

      {/* Apoyo y legales */}
      <section className="m-perfil-sec">
        <h2>Más</h2>

        <button className="m-set-row m-row-btn" onClick={() => Browser.open({ url: PROJECT_URL }).catch(() => {})}>
          <div className="m-set-info">
            <div className="m-set-name">❤ Apoyar el desarrollo</div>
            <div className="m-set-desc">Tinta Manga es gratis y sin anuncios. En la página del proyecto encuentras cómo apoyar.</div>
          </div>
          <span className="m-ch-go">›</span>
        </button>

        <button className="m-set-row m-row-btn" onClick={() => onVerLegal?.('terminos')}>
          <div className="m-set-info"><div className="m-set-name">Términos y condiciones</div></div>
          <span className="m-ch-go">›</span>
        </button>

        <button className="m-set-row m-row-btn" onClick={() => onVerLegal?.('privacidad')}>
          <div className="m-set-info"><div className="m-set-name">Política de privacidad</div></div>
          <span className="m-ch-go">›</span>
        </button>
      </section>

      <AboutSections />
    </div>
  )
}
