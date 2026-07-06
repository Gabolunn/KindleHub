import React from 'react'
import pkg from '../package.json'

const CONTACT_EMAIL = 'i72303821@gmail.com'

/** Pestaña «Más»: información de la app, aviso de contenido y privacidad. */
export default function AboutMobile() {
  return (
    <div className="page m-about">
      <div className="page-head">
        <h1>Tinta Manga</h1>
        <p className="m-about-ver">Versión {pkg.version}</p>
      </div>

      <section className="m-about-sec">
        <h2>Qué es esta app</h2>
        <p>
          Tinta Manga es un lector y agregador: busca manga en fuentes públicas de
          terceros y lo muestra en un lector cómodo, con seguimiento de tu lectura.
        </p>
      </section>

      <section className="m-about-sec">
        <h2>Sobre el contenido</h2>
        <p>
          Esta aplicación no aloja, sube ni distribuye ningún contenido. Todo el
          contenido proviene de fuentes públicas de terceros y pertenece a sus
          respectivos autores y editoriales. Si eres titular de derechos y quieres
          reportar un problema, escríbenos y lo atenderemos.
        </p>
      </section>

      <section className="m-about-sec">
        <h2>Privacidad</h2>
        <p>
          La app no recolecta ni comparte datos personales. No hay cuentas, ni
          anuncios, ni analíticas. Tu seguimiento de lectura (series seguidas,
          progreso, capítulos leídos) se guarda únicamente en este dispositivo y
          se borra al desinstalar la app. Las peticiones de contenido van
          directamente desde tu dispositivo a las fuentes de terceros.
        </p>
      </section>

      <section className="m-about-sec">
        <h2>Contacto</h2>
        <p className="m-about-mail">{CONTACT_EMAIL}</p>
      </section>
    </div>
  )
}

/** Aviso de primer arranque; se muestra una sola vez hasta que se acepta. */
export function Disclaimer({ onAccept }) {
  return (
    <div className="m-disclaimer">
      <div className="m-disclaimer-card">
        <div className="m-disclaimer-mark">墨</div>
        <h2>Antes de empezar</h2>
        <p>
          Tinta Manga es un lector: el contenido que muestra proviene de fuentes
          públicas de terceros y pertenece a sus respectivos autores. La app no
          aloja contenido, no recolecta datos personales y guarda tu progreso de
          lectura solo en este dispositivo.
        </p>
        <button className="rd-cta" onClick={onAccept}>Entendido</button>
      </div>
    </div>
  )
}
