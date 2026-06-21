import React, { useEffect, useState } from 'react'
import { useApp } from '../store.jsx'

const PROFILES = [
  { value: 'KPW34', label: 'Paperwhite 3/4 (8.ª/10.ª gen)' },
  { value: 'KPW5', label: 'Paperwhite 11.ª gen / Signature (2021)' },
  { value: 'K11', label: 'Kindle 11.ª gen (2022/2024)' },
  { value: 'KS', label: 'Kindle Scribe' },
  { value: 'KO', label: 'Kindle Oasis' },
  { value: 'KV', label: 'Kindle Voyage' },
  { value: 'K578', label: 'Kindle básico (gen previas)' }
]

export default function Configuracion() {
  const { settings, saveSettings, toast, tools, recheckTools } = useApp()
  const [form, setForm] = useState(null)
  const [pwd, setPwd] = useState('')
  const [saving, setSaving] = useState(false)
  const [testing, setTesting] = useState(false)
  const [watch, setWatch] = useState({ watching: false, folder: '' })

  useEffect(() => {
    if (settings) setForm(structuredClone(settings))
  }, [settings])

  useEffect(() => {
    window.api.watch.status().then(setWatch)
  }, [])

  if (!form) return <div className="page"><div className="loading">Cargando ajustes…</div></div>

  const update = (patch) => setForm((f) => ({ ...f, ...patch }))
  const updateSmtp = (patch) => setForm((f) => ({ ...f, smtp: { ...f.smtp, ...patch } }))

  async function pickFolder(field) {
    const dir = await window.api.system.pickFolder()
    if (dir) update({ [field]: dir })
  }

  async function pickExe(field) {
    const p = await window.api.system.pickExe()
    if (p) update({ [field]: p })
  }

  async function save() {
    setSaving(true)
    try {
      const patch = {
        kindleEmail: form.kindleEmail,
        downloadDir: form.downloadDir,
        watchDir: form.watchDir,
        autoSendWatch: form.autoSendWatch,
        autoConvertWatch: form.autoConvertWatch,
        kindleFormat: form.kindleFormat,
        mangaFormat: form.mangaFormat,
        mangaLanguage: form.mangaLanguage,
        convertEngine: form.convertEngine,
        kindleProfile: form.kindleProfile,
        calibrePath: form.calibrePath,
        kccPath: form.kccPath,
        previewerPath: form.previewerPath,
        usbSubfolder: form.usbSubfolder,
        smtp: {
          host: form.smtp.host,
          port: Number(form.smtp.port) || 587,
          secure: !!form.smtp.secure,
          user: form.smtp.user,
          from: form.smtp.from
        }
      }
      if (pwd) patch.smtp.password = pwd
      await saveSettings(patch)
      setPwd('')
      await recheckTools()
      toast('Ajustes guardados.', 'success')
    } catch (err) {
      toast('Error guardando: ' + err.message, 'error')
    } finally {
      setSaving(false)
    }
  }

  async function testSmtp() {
    setTesting(true)
    try {
      await window.api.email.test({
        host: form.smtp.host,
        port: Number(form.smtp.port) || 587,
        secure: !!form.smtp.secure,
        user: form.smtp.user,
        from: form.smtp.from,
        password: pwd || undefined
      })
      toast('Conexión SMTP correcta ✓', 'success')
    } catch (err) {
      toast('Falló la conexión SMTP: ' + err.message, 'error')
    } finally {
      setTesting(false)
    }
  }

  async function toggleWatch() {
    try {
      if (watch.watching) {
        const r = await window.api.watch.stop()
        setWatch((w) => ({ ...w, watching: r.watching }))
        toast('Vigilancia de carpeta detenida.', 'info')
      } else {
        const r = await window.api.watch.start()
        setWatch(r)
        toast('Vigilando la carpeta de importación.', 'success')
      }
    } catch (err) {
      toast(err.message, 'error')
    }
  }

  return (
    <div className="page">
      <header className="page-head">
        <h1>Ajustes</h1>
        <p className="muted">Configura tu Kindle, las herramientas, las carpetas y el envío.</p>
      </header>

      {/* Kindle */}
      <section className="settings-card">
        <h3>Kindle</h3>
        <label className="field">
          <span>Email de tu Kindle</span>
          <input
            type="email"
            placeholder="tu_kindle@kindle.com"
            value={form.kindleEmail}
            onChange={(e) => update({ kindleEmail: e.target.value })}
          />
          <small className="muted">Lo encuentras en Amazon → Dispositivos → tu Kindle.</small>
        </label>
        <div className="field-row">
          <label className="field">
            <span>Modelo de Kindle (perfil)</span>
            <select value={form.kindleProfile} onChange={(e) => update({ kindleProfile: e.target.value })}>
              {PROFILES.map((p) => (
                <option key={p.value} value={p.value}>{p.label}</option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Idioma manga</span>
            <select value={form.mangaLanguage} onChange={(e) => update({ mangaLanguage: e.target.value })}>
              <option value="es">Español</option>
              <option value="es-la">Español (LATAM)</option>
              <option value="en">Inglés</option>
            </select>
          </label>
        </div>
      </section>

      {/* Conversión */}
      <section className="settings-card">
        <h3>Conversión</h3>
        <div className="field-row">
          <label className="field">
            <span>Motor para manga</span>
            <select value={form.convertEngine} onChange={(e) => update({ convertEngine: e.target.value })}>
              <option value="auto">Automático (KCC si está, si no Calibre)</option>
              <option value="kcc">Kindle Comic Converter</option>
              <option value="calibre">Calibre</option>
            </select>
          </label>
          <label className="field">
            <span>Formato manga (USB)</span>
            <select value={form.mangaFormat} onChange={(e) => update({ mangaFormat: e.target.value })}>
              <option value="mobi">MOBI (recomendado)</option>
              <option value="azw3">AZW3</option>
              <option value="kfx">KFX (requiere plugin)</option>
              <option value="epub">EPUB (solo email)</option>
            </select>
          </label>
          <label className="field">
            <span>Formato libros</span>
            <select value={form.kindleFormat} onChange={(e) => update({ kindleFormat: e.target.value })}>
              <option value="epub">EPUB</option>
              <option value="azw3">AZW3</option>
              <option value="mobi">MOBI</option>
              <option value="pdf">PDF</option>
            </select>
          </label>
        </div>
        <small className="muted">
          Por <b>USB</b> el Kindle no lee EPUB: para manga usa MOBI/AZW3/KFX. EPUB sirve solo por email (Enviar a Kindle).
        </small>

        <div className="tools">
          <ToolRow
            name="Calibre"
            status={tools?.calibre}
            value={form.calibrePath}
            onPick={() => pickExe('calibrePath')}
            onClear={() => update({ calibrePath: '' })}
            help="https://calibre-ebook.com/download"
            helpText="Necesario para convertir. Se detecta solo si está instalado."
          />
          <ToolRow
            name="Kindle Comic Converter"
            status={tools?.kcc}
            value={form.kccPath}
            onPick={() => pickExe('kccPath')}
            onClear={() => update({ kccPath: '' })}
            help="https://github.com/ciromattia/kcc/releases"
            helpText="Mejor calidad de manga. Apunta a kcc-c2e.exe o instálalo con pip."
          />
          <ToolRow
            name="Kindle Previewer"
            status={tools?.previewer}
            value={form.previewerPath}
            onPick={() => pickExe('previewerPath')}
            onClear={() => update({ previewerPath: '' })}
            help="https://www.amazon.com/Kindle-Previewer/b?node=21381691011"
            helpText="Para previsualizar cómo se verá en el Kindle."
          />
          <button className="btn small" onClick={recheckTools}>Volver a detectar herramientas</button>
        </div>
      </section>

      {/* Carpetas */}
      <section className="settings-card">
        <h3>Carpetas</h3>
        <label className="field">
          <span>Carpeta de descargas</span>
          <div className="folder-pick">
            <input type="text" value={form.downloadDir} onChange={(e) => update({ downloadDir: e.target.value })} />
            <button className="btn" onClick={() => pickFolder('downloadDir')}>Elegir…</button>
          </div>
        </label>
        <label className="field">
          <span>Carpeta de importación (watch folder)</span>
          <div className="folder-pick">
            <input type="text" placeholder="Sin configurar" value={form.watchDir} onChange={(e) => update({ watchDir: e.target.value })} />
            <button className="btn" onClick={() => pickFolder('watchDir')}>Elegir…</button>
          </div>
          <small className="muted">
            Suelta aquí EPUB, PDF, CBZ, CBR o MOBI (de Anna's Archive, LibGen, etc.) y se procesarán solos.
          </small>
        </label>
        <label className="field">
          <span>Subcarpeta en el Kindle (USB, opcional)</span>
          <input type="text" placeholder="(raíz de \documents)" value={form.usbSubfolder} onChange={(e) => update({ usbSubfolder: e.target.value })} />
        </label>
        <div className="watch-status">
          <span className={`dot ${watch.watching ? 'on' : 'off'}`} />
          {watch.watching ? 'Vigilando la carpeta' : 'Vigilancia detenida'}
          <button className="btn small" onClick={toggleWatch}>
            {watch.watching ? 'Detener' : 'Iniciar'}
          </button>
        </div>
        <label className="check">
          <input type="checkbox" checked={form.autoConvertWatch} onChange={(e) => update({ autoConvertWatch: e.target.checked })} />
          Convertir automáticamente al formato Kindle
        </label>
        <label className="check">
          <input type="checkbox" checked={form.autoSendWatch} onChange={(e) => update({ autoSendWatch: e.target.checked })} />
          Enviar automáticamente por email al Kindle tras importar
        </label>
      </section>

      {/* SMTP */}
      <section className="settings-card">
        <h3>Envío por correo (SMTP)</h3>
        <p className="muted small">
          Para Gmail: host <code>smtp.gmail.com</code>, puerto <code>587</code>, y una
          <a href="https://myaccount.google.com/apppasswords" target="_blank" rel="noreferrer"> contraseña de aplicación</a>.
          El remitente debe estar autorizado en Amazon (correos aprobados).
        </p>
        <div className="field-row">
          <label className="field grow">
            <span>Servidor SMTP</span>
            <input type="text" placeholder="smtp.gmail.com" value={form.smtp.host} onChange={(e) => updateSmtp({ host: e.target.value })} />
          </label>
          <label className="field">
            <span>Puerto</span>
            <input type="number" value={form.smtp.port} onChange={(e) => updateSmtp({ port: e.target.value })} />
          </label>
          <label className="check inline">
            <input type="checkbox" checked={form.smtp.secure} onChange={(e) => updateSmtp({ secure: e.target.checked })} />
            SSL (465)
          </label>
        </div>
        <div className="field-row">
          <label className="field grow">
            <span>Usuario</span>
            <input type="text" placeholder="tu_correo@gmail.com" value={form.smtp.user} onChange={(e) => updateSmtp({ user: e.target.value })} />
          </label>
          <label className="field grow">
            <span>Contraseña {form.smtp.hasPassword ? '(guardada)' : ''}</span>
            <input
              type="password"
              placeholder={form.smtp.hasPassword ? '•••••••• (sin cambios)' : 'Contraseña de aplicación'}
              value={pwd}
              onChange={(e) => setPwd(e.target.value)}
            />
          </label>
        </div>
        <label className="field">
          <span>Remitente (From)</span>
          <input type="text" placeholder="tu_correo@gmail.com (autorizado en Amazon)" value={form.smtp.from} onChange={(e) => updateSmtp({ from: e.target.value })} />
        </label>
        <button className="btn" onClick={testSmtp} disabled={testing}>
          {testing ? 'Probando…' : 'Probar conexión'}
        </button>
      </section>

      <div className="save-bar">
        <button className="btn primary big" onClick={save} disabled={saving}>
          {saving ? 'Guardando…' : 'Guardar ajustes'}
        </button>
      </div>
    </div>
  )
}

function ToolRow({ name, status, value, onPick, onClear, help, helpText }) {
  const available = status?.available
  return (
    <div className="tool-row">
      <div className="tool-row-head">
        <span className="tool-name">{name}</span>
        {available === true && <span className="status st-sent">Detectado ✓</span>}
        {available === false && <span className="status st-err">No detectado</span>}
        {available === undefined && <span className="muted small">Comprobando…</span>}
      </div>
      <div className="folder-pick">
        <input type="text" placeholder="Detección automática (o elige la ruta)" value={value || ''} readOnly />
        <button className="btn small" onClick={onPick}>Buscar…</button>
        {value && <button className="btn small ghost" onClick={onClear}>Quitar</button>}
      </div>
      <small className="muted">
        {helpText} <a href={help} target="_blank" rel="noreferrer">Descargar</a>
      </small>
    </div>
  )
}
