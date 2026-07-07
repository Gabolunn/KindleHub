# Guía de publicación en Google Play — Tinta Manga

Todo lo que hay que hacer en Play Console, con los textos listos para copiar.
Los pasos técnicos (firma, AAB, CI) están en [README.md](README.md).

## 0. Riesgo asumido (léelo una vez)

Google Play prohíbe apps que faciliten acceso a contenido con copyright sin
autorización. Tinta Manga lee fuentes públicas de terceros, así que **existe
riesgo real de rechazo o retiro posterior**, incluso haciendo todo lo demás bien.
Mitigaciones aplicadas: nombre/descripción neutros (sin nombrar fuentes), rating
16+, disclaimer dentro de la app, email de contacto para reclamaciones. El canal
de respaldo permanente es el APK en GitHub Releases (página en `docs/`).

## 1. Cuenta de desarrollador (tú)

1. Crea la cuenta personal en https://play.google.com/console (US$25, pago único).
2. Completa la **verificación de identidad** (documento oficial; tarda 1–5 días).
3. Nota: por ser cuenta personal nueva, **no puedes publicar en producción
   directamente**: antes hay que superar un *closed testing* con **12 testers
   opted-in durante 14 días seguidos** (detalle en §5).

## 2. Crear la app en Play Console

- Nombre de la app: **Tinta Manga**
- Idioma predeterminado: **Español (Latinoamérica)** (o España, según tu público)
- Tipo: **App** · Gratis
- Declaraciones: sin anuncios ✓

## 3. Ficha de la tienda (textos listos)

**Descripción corta (máx. 80 caracteres):**

> Lector de manga en español: sigue tus series y lee capítulo a capítulo.

**Descripción larga (sugerida):**

> Tinta Manga es un lector de manga pensado para leer cómodo en el teléfono.
>
> • Busca títulos en varias fuentes públicas y elige la que mejor funcione.
> • Lector en streaming: lee capítulo a capítulo sin descargas ni esperas.
> • Modo webtoon (tira vertical) y modo paginado con dirección manga (RTL).
> • Sigue tus series: progreso de lectura, capítulos leídos y aviso de capítulos nuevos.
> • Reanuda exactamente donde lo dejaste, incluso tras cerrar la app.
> • Sin cuentas, sin anuncios y sin recolección de datos: tu lectura se queda en tu dispositivo.
>
> Tinta Manga es un lector/agregador: no aloja contenido; este proviene de
> fuentes públicas de terceros y pertenece a sus respectivos autores.
> Contacto: i72303821@gmail.com

**Reglas de los textos:** no mencionar MangaDex/InManga/MangaOni ni marcas
(Kindle incluido); no usar palabras tipo "gratis sin licencia", "sin pagar",
nombres de obras o editoriales.

**URL de política de privacidad:** `https://gabolunn.github.io/Tinta-Manga/privacy.html`
(requiere repo público + activar GitHub Pages: Settings → Pages → Deploy from
branch → `master` carpeta `/docs`; hazlo antes de rellenar la ficha en Play Console).

## 4. Formularios obligatorios

**Data Safety (Seguridad de los datos) — respuestas exactas (con cuentas opcionales):**
- ¿Recopila datos de usuario? → **Sí** (solo si el usuario crea cuenta, que es opcional)
  - Información personal → **Dirección de correo** y **Nombre**: para gestión de la cuenta; opcional; no se comparte.
  - Actividad en la app → **Historial de lectura/acciones en la app**: para funcionalidad (sincronización); opcional; no se comparte.
- ¿Comparte datos con terceros? → **No**
- ¿Los datos se cifran en tránsito? → **Sí** (HTTPS)
- ¿Permite solicitar la eliminación? → **Sí**: en la app (Perfil → Eliminar cuenta) y por correo.
- ⚠️ Google exige además una **URL web de eliminación de cuenta**: crear página simple en docs/ explicando el borrado in-app + correo de contacto, y pegarla en el formulario.

**Contenido +18:** la app tiene un filtro de contenido adulto desactivado por defecto
y solo activable con cuenta. **OJO para Play**: la política de contenido sexual de
Google es dura — considera dejar el toggle +18 SOLO en el APK de GitHub y
compilar la versión de Play sin él si la revisión se pone difícil.

**Clasificación de contenido (IARC):** responde honesto — la app da acceso a
cómics que pueden incluir violencia y temas sugerentes → marca que la app
**muestra contenido generado/provisto por terceros** y las casillas de violencia
moderada/temas sugerentes. Resultado esperado: **PEGI 16 / Teen+**. NUNCA
respondas para conseguir "Everyone": es causa clásica de retiro posterior.

**Público objetivo:** 16+ (no marcar que apunta a niños).

**Anuncios:** No contiene anuncios.

## 5. Assets del listing

| Asset | Tamaño | Nota |
|---|---|---|
| Icono | 512×512 PNG (sin transparencia) | mismo arte que el icono de la app |
| Feature graphic | 1024×500 PNG/JPG | fondo #14100b + marca 墨 + "Tinta Manga" |
| Screenshots teléfono | mín. 2, ideal 4–6 (relación 9:16) | captúralos en el emulador |

Screenshots sugeridos: Inicio con series, búsqueda, lector webtoon, ficha de
serie. **Usa series poco reconocibles** (nada de franquicias famosas) para no
regalar motivos de rechazo.

## 6. Closed testing (obligatorio para cuenta personal)

1. Crea una pista de **Closed testing** → sube el AAB (el que genera el workflow
   de release o `gradlew bundleRelease` local).
2. Crea una lista de testers por email y comparte el enlace de opt-in.
3. Necesitas **12+ testers con opt-in simultáneo durante 14 días seguidos**.
   Consigue 15–16 para tener margen (si baja de 12, el contador puede reiniciarse).
   Los testers deben **instalar y abrir la app** durante ese período.
   Si te faltan testers: r/AndroidClosedTesting o comunidades similares.
4. Pasados los 14 días, en el panel aparece **"Solicitar acceso a producción"**:
   responde el cuestionario (cómo probaste, qué feedback recibiste, a quién va dirigida).
5. Revisión de Google: ~2–7 días. Después ya puedes publicar en **Producción**.

## 7. Cada release nueva

1. Sube la versión en el tag: `git tag v1.0.1 && git push --tags`
   (el versionCode se deriva solo: 1.0.1 → 10001).
2. El workflow crea el GitHub Release con APK + AAB.
3. Sube el AAB a la pista correspondiente de Play Console y publica.

## 8. Si Google rechaza o retira la app

- Lee el motivo exacto en el email de Play Console; a veces basta ajustar el
  listing (textos/screenshots) y apelar.
- El canal GitHub Releases sigue vivo: la página de `docs/` es el plan B y la
  gente puede seguir instalando el APK.
- No repitas la sumisión sin cambios: cada rechazo suma strikes a la cuenta.
