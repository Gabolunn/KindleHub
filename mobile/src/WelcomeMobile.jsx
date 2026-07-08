import React from 'react'

/**
 * Bienvenida de primer arranque: marca completa + elegir cómo empezar.
 * Sustituye al antiguo aviso simple: el disclaimer va integrado abajo.
 */
export default function WelcomeMobile({ onCrearCuenta, onIniciarSesion, onProbar, onVerLegal }) {
  return (
    <div className="m-welcome">
      <div className="m-welcome-body">
        <div className="m-welcome-seal">墨</div>
        <h1 className="m-welcome-title">Tinta Manga</h1>
        <p className="m-welcome-tag">Lector de manga en español · gratis · sin anuncios</p>

        <ul className="m-welcome-feats">
          <li>Miles de series con capítulos en español</li>
          <li>Sigue tus series y retoma en la página exacta</li>
          <li>Descarga capítulos y lee sin conexión</li>
        </ul>

        <div className="m-welcome-actions">
          <button className="btn primary m-welcome-btn" onClick={onCrearCuenta}>Crear cuenta gratis</button>
          <button className="btn m-welcome-btn" onClick={onIniciarSesion}>Iniciar sesión</button>
          <button className="m-welcome-ghost" onClick={onProbar}>Probar la app sin cuenta →</button>
          <p className="m-welcome-hint">Sin cuenta puedes leer los primeros 2 capítulos de cada serie.</p>
        </div>
      </div>

      <p className="m-welcome-legal">
        El contenido proviene de fuentes públicas de terceros y pertenece a sus autores.
        Al continuar aceptas los <button className="m-link" onClick={() => onVerLegal?.('terminos')}>términos</button> y
        la <button className="m-link" onClick={() => onVerLegal?.('privacidad')}>política de privacidad</button>.
      </p>
    </div>
  )
}
