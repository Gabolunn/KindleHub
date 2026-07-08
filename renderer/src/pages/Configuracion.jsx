import React, { useEffect, useState } from 'react'
import { useApp } from '../store.jsx'

export default function Configuracion() {
  const { settings, saveSettings, toast, tools, recheckTools } = useApp()
  const [form, setForm] = useState(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (settings) setForm(structuredClone(settings))
  }, [settings])

  if (!form) return <div className="page"><div className="loading">Cargando ajustes…</div></div>

  const update = (patch) => setForm((f) => ({ ...f, ...patch }))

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
      await saveSettings({
        downloadDir: form.downloadDir,
        mangaFormat: form.mangaFormat,
        mangaLanguage: form.mangaLanguage,
        convertEngine: form.convertEngine,
        calibrePath: form.calibrePath
      })
      await recheckTools()
      toast('Ajustes guardados.', 'success')
    } catch (err) {
      toast('Error guardando: ' + err.message, 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="page">
      <header className="page-head">
        <h1>Ajustes</h1>
        <p className="muted">Carpeta de descargas, idioma y conversión.</p>
      </header>

      <section className="settings-card">
        <h3>Descargas</h3>
        <label className="field">
          <span>Carpeta de descargas</span>
          <div className="folder-pick">
            <input type="text" value={form.downloadDir} onChange={(e) => update({ downloadDir: e.target.value })} />
            <button className="btn" onClick={() => pickFolder('downloadDir')}>Elegir…</button>
          </div>
        </label>
        <div className="field-row">
          <label className="field">
            <span>Idioma manga</span>
            <select value={form.mangaLanguage} onChange={(e) => update({ mangaLanguage: e.target.value })}>
              <option value="es">Español</option>
              <option value="es-la">Español (LATAM)</option>
              <option value="en">Inglés</option>
            </select>
          </label>
          <label className="field">
            <span>Formato de salida</span>
            <select value={form.mangaFormat} onChange={(e) => update({ mangaFormat: e.target.value })}>
              <option value="pdf">PDF (integrado, sin instalar nada)</option>
              <option value="mobi">MOBI (requiere Calibre)</option>
              <option value="azw3">AZW3 (requiere Calibre)</option>
            </select>
          </label>
        </div>
      </section>

      <section className="settings-card">
        <h3>Calibre (opcional)</h3>
        <p className="muted small">
          Solo hace falta si quieres MOBI/AZW3 en lugar de PDF.
          <a href="https://calibre-ebook.com/download" target="_blank" rel="noreferrer"> Descargar Calibre</a>
        </p>
        <div className="tool-row">
          <div className="tool-row-head">
            <span className="tool-name">Calibre</span>
            {tools?.calibre?.available === true && <span className="status st-sent">Detectado ✓</span>}
            {tools?.calibre?.available === false && <span className="status st-err">No detectado</span>}
          </div>
          <div className="folder-pick">
            <input type="text" placeholder="Detección automática" value={form.calibrePath || ''} readOnly />
            <button className="btn small" onClick={() => pickExe('calibrePath')}>Buscar…</button>
            {form.calibrePath && <button className="btn small ghost" onClick={() => update({ calibrePath: '' })}>Quitar</button>}
          </div>
        </div>
        <button className="btn small" onClick={recheckTools}>Volver a detectar</button>
      </section>

      <div className="save-bar">
        <button className="btn primary big" onClick={save} disabled={saving}>
          {saving ? 'Guardando…' : 'Guardar ajustes'}
        </button>
      </div>
    </div>
  )
}
