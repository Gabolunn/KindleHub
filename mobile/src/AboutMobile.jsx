import React from 'react'
import pkg from '../package.json'

const CONTACT_EMAIL = 'i72303821@gmail.com'

/** Secciones informativas (se muestran al final del Perfil). */
export function AboutSections() {
  return (
    <>
      <section className="m-about-sec">
        <h2>Acerca de Tinta Manga</h2>
        <p>
          Versión {pkg.version}. Tinta Manga es un lector y agregador: busca manga en
          fuentes públicas de terceros y lo muestra en un lector cómodo, con
          seguimiento de tu lectura.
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
        <p className="m-credit">
          Parte del catálogo y las estadísticas provienen de MangaDex. Créditos a
          los grupos de scanlation, indicados en cada capítulo.
        </p>
      </section>

      <section className="m-about-sec">
        <h2>Privacidad</h2>
        <p>
          Sin cuenta, la app no recolecta ningún dato: todo vive en este dispositivo.
          Si creas una cuenta (opcional), tu correo y tu actividad de lectura se
          guardan cifrados en la nube solo para sincronizar entre dispositivos;
          nunca se comparten ni se usan para publicidad, y puedes eliminarlos desde
          Perfil → Eliminar cuenta. Sin anuncios ni analíticas, con o sin cuenta.
        </p>
      </section>

      <section className="m-about-sec">
        <h2>Contacto</h2>
        <p className="m-about-mail">{CONTACT_EMAIL}</p>
      </section>
    </>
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
