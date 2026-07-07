# Roadmap Tinta Manga — priorizado

Fruto de investigar 89 features de Mihon/Tachiyomi (y forks), Kotatsu, Paperback,
Comick, Cubari, MANGA Plus, WEBTOON, Viz, INKR y Tapas + wishlists de la
comunidad (Reddit, issues de GitHub, reviews de Play). Deduplicadas en ~35 items.

**Criterios**: impacto usuario × viabilidad Capacitor/WebView × coherencia con
"todo local, sin cuentas". Esfuerzo: S (horas–1 día), M (días), L (semanas).

---

## v1.1 — Antes de publicar (quick wins)

### Descargas y datos
- **Backup y restauración local (con auto-backup al abrir)** — exportar/importar todo el estado (seguidos, progreso por página, ajustes) a JSON vía Filesystem/Share; auto-guardar los últimos N al arrancar la app. *(Mihon, Kotatsu, Aidoku — queja nº1 en reviews de lectores sin cuentas)* — **S**

### Biblioteca y seguimiento
- **"Continuar leyendo" en Inicio** — fila hero con la serie en curso y botón que reabre en la página exacta; el progreso ya se guarda, es solo UI. *(WEBTOON, INKR, Kotatsu)* — **S**
- **Historial navegable** — lista cronológica completa (serie + capítulo + fecha) con búsqueda y "retomar aquí", aunque no sigas la serie. *(Mihon, INKR, Kotatsu)* — **S**
- **Marcar anteriores como leídos** — acción sobre un capítulo que marca todos los previos. *(Mihon)* — **S**
- **Snackbar de deshacer** — al dejar de seguir / borrar descargas / marcar en lote, "Deshacer" 5 s en vez de diálogo. *(TachiyomiJ2K)* — **S**

### Lector
- **Pantalla de fin de capítulo** — transición "Terminado cap X / Siguiente cap Y" con aviso de huecos; si era el último, similares por tags de MangaDex. *(Mihon + WEBTOON/INKR)* — **S**
- **Ajustes de lectura por serie + detección auto de webtoon** — persistir modo/orientación por serie y auto-elegir webtoon por tag "Long Strip" o aspect ratio. *(Mihon, Kotatsu, TachiyomiSY)* — **S**
- **Brillo propio + filtros nocturnos** — slider con negativos (overlay negro), tinte cálido, escala de grises e inversión; todo CSS. *(Mihon)* — **S**
- **Zonas de toque configurables** — layouts de avance/retroceso/menú con overlay de ayuda al abrir. *(Mihon)* — **S/M**
- **Deduplicación de scanlators (MangaDex)** — agrupar duplicados por número de capítulo, grupo preferido por serie, "ver otras versiones"; dolor real del catálogo en español. *(Comick, issues top de Mihon)* — **M**

### Plataforma y calidad
- **Tema AMOLED negro puro** — variante CSS variables. *(Mihon/J2K)* — **S**
- **Bloqueo de orientación en el lector** — libre/retrato/paisaje por lector y por serie con @capacitor/screen-orientation. *(Mihon)* — **S**

---

## v1.2 — Primeras actualizaciones

### Descargas y datos
- **Flujo offline "mágico"**: descargar siguientes N mientras lees + auto-borrado de leídos + solo Wi-Fi (@capacitor/network). Clave para Latam/transporte. *(Mihon)* — **M**
- **Descarga masiva desde la ficha** — "siguientes 5/10/25, no leídos, todos" + selección múltiple con long-press. *(Mihon)* — **S/M**
- **Cola de descargas gestionable** — pausar/reanudar/reordenar; secuencial por fuente (vital para no quemar InManga/MangaOni). *(Mihon)* — **M**
- **Descarga automática de caps nuevos** — al detectar novedades en seguidos. *(Mihon, Kotatsu)* — **M**
- **Modo "solo descargados"** — filtro global para uso puramente offline. *(Mihon)* — **S**

### Biblioteca y seguimiento
- **Categorías + filtros/orden + badges** — categorías de usuario en "Siguiendo", filtrar por no leídos/descargados, ordenar por último leído/caps pendientes, contadores en portadas. *(Mihon, Kotatsu, Paperback)* — **M**
- **Notificaciones locales de capítulos nuevos** — chequeo periódico en background (12–24 h) + Local Notifications agrupadas; el delta de retención más grande de toda la lista. *(Mihon, Kotatsu, WEBTOON)* — **M/L**
- **Migración entre fuentes conservando progreso** — reutiliza el matching por títulos alternativos que ya existe; imprescindible con fuentes de scraping. *(Mihon/SY)* — **M**
- **Lista "Leer más tarde"** — cola de pendientes separada de seguidos. *(INKR, Crunchyroll)* — **S**
- **Modo incógnito** — pausa historial/progreso con indicador en el lector. *(Mihon, Kotatsu)* — **S**
- **Editar ficha local** — portada personalizada, título mostrado y notas privadas. *(issues top Mihon/Kotatsu)* — **S/M**

### Descubrimiento
- **Recomendaciones locales "porque sigues X" + similares en ficha** — tags compartidos y "related" de la API MangaDex, excluyendo ya seguidas; sin ML ni cuenta. *(Kotatsu, INKR, SY)* — **M**
- **Colecciones curadas por JSON remoto** — estanterías editoriales servidas desde GitHub Pages; actualizas el Inicio sin publicar versión. *(WEBTOON, INKR)* — **S/M**
- **Sección Estrenos** — "nuevas series con capítulos en español" (orden por createdAt). *(MANGA Plus)* — **S**
- **Próximo capítulo estimado + "salieron hoy"** — mediana de intervalos entre caps; ocultar si es irregular. *(WEBTOON, MANGA Plus)* — **S/M**
- **Compartir series/listas por QR o enlace** — serializar ids fuente+serie a base64; social sin backend y mini-backup entre móviles. *(Cubari, Comick)* — **S/M**

### Lector
- **Pasar página con botones de volumen** — interceptar KeyEvent en MainActivity (~30 líneas nativas); lo más citado para leer con una mano. *(Mihon, Kotatsu)* — **M**
- **Modos de escalado + split de páginas dobles** — fit width/height, posición inicial según RTL, partir spreads con canvas. *(Mihon)* — **M**
- **Pulsación larga sobre página** — guardar en galería / compartir / poner como portada. *(Mihon)* — **S/M**
- **Auto-scroll en webtoon** — requestAnimationFrame + keep-awake ya existente. *(Kotatsu)* — **S**
- **Abrir capítulo en WebView interno** — vía de rescate anti-Cloudflare para InManga/MangaOni. *(Mihon)* — **M**

### Plataforma y calidad
- **Bloqueo con PIN/biometría + FLAG_SECURE** — plugin biométrico + 1 línea nativa. *(Mihon, Kotatsu)* — **S/M**
- **Estadísticas ampliadas + racha ligera** — tiempo leído, top géneros, racha que perdona un día. *(J2K, Kotatsu, Tapas)* — **S/M**
- **Más fuentes en español (Olympus, ManhwaWeb; TMO con cautela)** — la petición eterna del público hispano; evaluar rate-limits/Cloudflare por fuente. *(extensiones ES de Mihon/Kotatsu)* — **L (continuo)**

---

## v2 — Con cuentas/sync (o equivalentes sin backend)

- **Tracking con AniList/MAL/Kitsu** — OAuth del usuario contra el tracker (sin backend propio); MangaDex ya expone los links AniList/MAL, lo que resuelve el matching. *(Mihon, Kotatsu, Paperback)* — **L**
- **Sync entre dispositivos sin servidor propio** — remotestorage.js o backup JSON a Drive del usuario; el 80 % del "sync" manteniendo la filosofía local. *(Cubari, Aidoku)* — **M/L**
- **Fusión de series entre fuentes (merge)** — lista combinada de capítulos cuando a MangaDex ES le faltan tomos. *(Neko, SY)* — **L**
- **Fuente local / importar-exportar CBZ** — leer colecciones propias (SAF + fflate) y exportar descargas como CBZ. *(Mihon, Kotatsu, Paperback)* — **M**
- **Inicio personalizable (búsquedas guardadas como carruseles)**. *(Paperback 0.9)* — **M**

---

## No hacer (y por qué)

- **Comentarios/reacciones públicas por capítulo** — exige backend, cuentas y moderación (riesgo extra en Play con este contenido). *(MANGA Plus, WEBTOON)*
- **Push real (servidor)** — no hay backend; las notificaciones locales con chequeo en background cubren el caso.
- **Recompensas/check-in monetizado** — decidido: sin monetización; la racha cosmética de v1.2 ya cubre el hábito. *(Tapas)*
- **Categorías dinámicas y app shortcuts** — bajo impacto para su coste; revisar solo si la biblioteca media supera ~30 series. *(J2K)*
- **Modo e-ink** — nicho minúsculo; puede entrar algún día como easter egg. *(Mihon)*
- **Saltar duplicados al avanzar / precarga configurable** — subsumidos: la deduplicación de scanlators (v1.1) elimina el problema de raíz.

---

## TOP 5 para la v1.1

1. **Backup y restauración local** — en una app 100 % local es la única red de seguridad; "perdí mi biblioteca al reinstalar" es la review de 1★ garantizada y se evita con un día de trabajo.
2. **"Continuar leyendo" en Inicio** — reduce a un toque el gesto más frecuente; la mejor relación impacto/esfuerzo de toda la lista.
3. **Deduplicación de scanlators en MangaDex** — el catálogo en español es el core y hoy puede mostrar el mismo capítulo 2–4 veces; arreglarlo diferencia a Tinta Manga para su público objetivo.
4. **Pantalla de fin de capítulo con "siguiente"** — encadena lecturas (retención pura) y resuelve la desorientación entre capítulos.
5. **Marcar anteriores como leídos + brillo/filtros nocturnos** — el primero desbloquea a quien migra con series a medias; el segundo es la mejora de lector con más valor percibido por línea de código.

Racional del corte: la v1.1 solo incluye cosas sin código nativo nuevo y sin
background (todo JS/CSS + Filesystem), publicables en días. Lo nativo (volumen,
biometría, WorkManager) se concentra en v1.2 para no retrasar la salida a Play.
