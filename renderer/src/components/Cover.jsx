import React, { useState, useEffect } from 'react'

/**
 * Portada traída por el proceso principal (DoH) para esquivar el bloqueo DNS del
 * navegador. Devuelve un data URL; muestra un placeholder si falla.
 */
export default function Cover({ url, alt, className = 'cover', big }) {
  const [src, setSrc] = useState('')
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let alive = true
    setSrc('')
    setFailed(false)
    if (!url || !window.api?.system?.image) { setFailed(true); return }
    try {
      window.api.system
        .image(url)
        .then((d) => { if (alive) d ? setSrc(d) : setFailed(true) })
        .catch(() => { if (alive) setFailed(true) })
    } catch {
      setFailed(true)
    }
    return () => { alive = false }
  }, [url])
  const cls = `${className}${big ? ' big' : ''}`
  if (failed || !src) return <div className={`${cls} placeholder`} />
  return <img className={cls} src={src} alt={alt} />
}
