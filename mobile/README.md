# KindleHub Manga — App Android

Versión móvil de KindleHub, centrada en **leer manga en español en el teléfono**.
Reutiliza el mismo frontend React del escritorio (`../renderer/src`) y sólo cambia
la capa de plataforma:

- **Red**: `CapacitorHttp` hace las peticiones desde código nativo de Android
  (no desde el WebView), así **evita CORS** y usa el **DNS del sistema**
  (Android suele traer DNS privado con DoH, por lo que el bloqueo DNS del ISP
  normalmente no afecta al teléfono).
- **Guardado**: series seguidas, progreso y capítulos leídos con
  `@capacitor/preferences`.
- **Sin Kindle/USB/descargas**: en el móvil el foco es leer en streaming.

## Cómo obtener el APK (sin instalar nada pesado)

El repositorio incluye un flujo de **GitHub Actions** que compila el APK en la nube:

1. Sube este repositorio a GitHub (con GitHub Desktop: *Add → Add Existing
   Repository* y luego *Publish repository*).
2. En GitHub, entra en la pestaña **Actions** → workflow **Build Android APK** →
   **Run workflow** (o se ejecuta solo al hacer push a `main`/`master`).
3. Cuando termine (unos minutos), abre la ejecución y descarga el artifact
   **KindleHub-Manga-APK**. Dentro está `app-debug.apk`.
4. Pásalo al teléfono e instálalo (activa *Instalar apps de orígenes
   desconocidos* para tu explorador de archivos).

## Compilar en tu PC (alternativa)

Necesitas **Android Studio** (incluye JDK + SDK). Luego:

```bash
cd mobile
npm install
npm run build          # compila la web a mobile/dist
npx cap add android    # genera el proyecto Android (una vez)
npx cap open android   # abre Android Studio → Run / Build APK
```

## Desarrollo de la UI (en el navegador)

```bash
cd mobile
npm run dev            # http://localhost:5173
```

Ojo: en el navegador las fuentes de manga fallan por CORS; eso es normal y **sólo
ocurre en el navegador**. En el APK real (red nativa) sí cargan.
