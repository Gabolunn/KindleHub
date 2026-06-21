import React from 'react'
import { useApp } from '../store.jsx'

const PHASE_LABEL = {
  descargando: 'Descargando',
  convirtiendo: 'Convirtiendo',
  listo: 'Listo'
}

function fmtSpeed(bps) {
  if (!bps || bps <= 0) return ''
  const mb = bps / (1024 * 1024)
  if (mb >= 1) return mb.toFixed(1) + ' MB/s'
  return Math.max(1, Math.round(bps / 1024)) + ' KB/s'
}

function fmtEta(s) {
  if (!s || s <= 0) return ''
  const total = Math.round(s)
  const m = Math.floor(total / 60)
  const sec = total % 60
  return m > 0 ? `${m}m ${sec}s` : `${sec}s`
}

export default function DownloadsTray() {
  const { jobs } = useApp()
  const list = Object.values(jobs)
  if (list.length === 0) return null

  return (
    <div className="tray">
      <div className="tray-title">Tareas en curso</div>
      {list.map((j) => {
        const speed = fmtSpeed(j.speed)
        const eta = fmtEta(j.eta)
        return (
          <div key={j.id} className="tray-job">
            <div className="tray-job-head">
              <span className="tray-job-label" title={j.label}>{j.label || 'Tarea'}</span>
              <span className="tray-job-phase">{PHASE_LABEL[j.phase] || j.phase}</span>
            </div>
            <div className="progress">
              <div
                className={`progress-bar ${j.percent == null ? 'indeterminate' : ''}`}
                style={j.percent != null ? { width: `${j.percent}%` } : undefined}
              />
            </div>
            {j.phase === 'descargando' && (speed || eta) && (
              <div className="tray-job-stats">
                <span>{j.percent != null ? `${j.percent}%` : ''}</span>
                <span>{speed}{speed && eta ? ' · ' : ''}{eta ? `${eta} restante` : ''}</span>
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}
