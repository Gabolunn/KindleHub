import React, { useState } from 'react'
import { createPortal } from 'react-dom'

/** Términos y condiciones + Política de privacidad, legibles dentro de la app. */
export default function LegalMobile({ initial = 'terminos', onClose }) {
  const [tab, setTab] = useState(initial)

  return createPortal((
    <div className="m-ficha m-legal-page">
      <div className="m-ficha-top">
        <button className="rd-btn" onClick={onClose}>‹ Volver</button>
        <span className="m-lista-title">{tab === 'terminos' ? 'Términos y condiciones' : 'Política de privacidad'}</span>
      </div>
      <div className="m-ficha-scroll m-legal">
        <div className="m-auth-tabs">
          <button className={`chip ${tab === 'terminos' ? 'on' : ''}`} onClick={() => setTab('terminos')}>Términos</button>
          <button className={`chip ${tab === 'privacidad' ? 'on' : ''}`} onClick={() => setTab('privacidad')}>Privacidad</button>
        </div>

        {tab === 'terminos' ? (
          <>
            <p className="m-legal-date">Última actualización: 7 de julio de 2026</p>

            <h2>1. Qué es Tinta Manga</h2>
            <p>Tinta Manga es una aplicación gratuita de lectura: un lector y agregador
               que busca y muestra contenido publicado en fuentes públicas de terceros.
               La aplicación <strong>no aloja, sube ni distribuye</strong> ningún contenido.</p>

            <h2>2. Uso de la aplicación</h2>
            <p>Puedes usar la app con o sin cuenta. Te comprometes a usarla solo para
               fines personales y no comerciales, a no intentar vulnerar sus medidas de
               seguridad y a no usar los servidores de sincronización para otros fines.</p>

            <h2>3. Contenido de terceros</h2>
            <p>Todo el contenido mostrado pertenece a sus respectivos autores,
               editoriales y traductores. Si eres titular de derechos y quieres reportar
               un problema, escríbenos y lo atenderemos con prioridad.</p>

            <h2>4. Cuentas</h2>
            <p>La cuenta es opcional y gratuita. Eres responsable de mantener tu
               contraseña en secreto. Podemos suspender cuentas que abusen del servicio.
               Puedes eliminar tus datos desde Perfil → Eliminar cuenta.</p>

            <h2>5. Contenido para adultos</h2>
            <p>El filtro de contenido +18 está desactivado por defecto y solo puede
               activarlo un usuario con sesión iniciada. Al activarlo declaras ser mayor
               de 18 años.</p>

            <h2>6. Garantías y responsabilidad</h2>
            <p>La app se ofrece «tal cual», sin garantías. Las fuentes de terceros pueden
               fallar o desaparecer. En la medida que permita la ley, no somos responsables
               de daños derivados del uso de la aplicación.</p>

            <h2>7. Cambios</h2>
            <p>Podemos actualizar estos términos; los cambios relevantes se anunciarán en
               la propia app. El uso continuado implica aceptación.</p>

            <h2>8. Contacto</h2>
            <p>i72303821@gmail.com</p>
          </>
        ) : (
          <>
            <p className="m-legal-date">Última actualización: 7 de julio de 2026</p>

            <h2>Resumen</h2>
            <p><strong>Sin cuenta, la app no recolecta ningún dato personal.</strong>
               Sin anuncios, sin analíticas, sin rastreadores.</p>

            <h2>Datos en tu dispositivo</h2>
            <p>Tu actividad de lectura (series, progreso, leídos, historial, descargas y
               ajustes) se guarda en el almacenamiento privado de la app y se borra al
               desinstalarla. Puedes exportarla e importarla desde Perfil.</p>

            <h2>Cuenta opcional</h2>
            <p>Si creas una cuenta se almacenan: tu <strong>correo</strong> y
               <strong> nombre</strong> (para identificarte), tu contraseña
               <strong> cifrada con hash</strong> (nunca en texto plano) y tu actividad
               de lectura asociada a la cuenta, con el único fin de sincronizar entre
               dispositivos. Viaja siempre cifrada (HTTPS) y no se comparte con nadie
               ni se usa para publicidad.</p>

            <h2>Eliminación</h2>
            <p>Desde Perfil → Eliminar cuenta borras tus datos de la nube al instante.
               También puedes solicitarlo por correo.</p>

            <h2>Conexiones de red</h2>
            <p>Para mostrar contenido, la app se conecta directamente a fuentes públicas
               de terceros, sujetas a sus propias políticas, como al visitar cualquier
               sitio web. No añadimos identificadores personales a esas peticiones.</p>

            <h2>Menores</h2>
            <p>La app está clasificada para mayores de 16 años. El contenido +18 exige
               cuenta y declaración de mayoría de edad.</p>

            <h2>Contacto</h2>
            <p>i72303821@gmail.com</p>
          </>
        )}
      </div>
    </div>
  ), document.body)
}
