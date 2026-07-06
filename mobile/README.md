# Tinta Manga — App móvil (Android, iOS preparado)

Versión móvil de este proyecto, centrada en **leer manga en español en el teléfono**
(en las tiendas se llama **Tinta Manga**, appId `com.tintamanga.app`; el escritorio
sigue siendo KindleHub). Reutiliza el mismo frontend React del escritorio
(`../renderer/src`) y sólo cambia la capa de plataforma:

- **Red**: `CapacitorHttp` hace las peticiones desde código nativo de Android
  (no desde el WebView), así **evita CORS** y usa el **DNS del sistema**.
- **Guardado**: series seguidas, progreso y capítulos leídos con `@capacitor/preferences`.
- **Sin Kindle/USB/descargas**: en el móvil el foco es leer en streaming.

Stack: Capacitor 8 · targetSdk 36 (Android 16) · minSdk 24 (Android 7.0) · Node 22+.

> La guía de publicación en Google Play (cuenta, testers, textos del listing,
> Data Safety) está en [PLAY_STORE.md](PLAY_STORE.md).

## Probar la app (QA)

### Opción A: APK de la nube (sin instalar nada)

1. Sube el repo a GitHub (GitHub Desktop: *Add Existing Repository* → *Publish*).
2. Pestaña **Actions** → **Build Android APK** → **Run workflow**.
3. Descarga el artifact **TintaManga-debug-APK** y pasa `app-debug.apk` al teléfono.
4. Instálalo (activa *instalar apps de orígenes desconocidos*).

### Opción B: en tu PC con Android Studio (recomendada para depurar)

Necesitas **Android Studio** reciente (incluye JDK y SDK; para SDK 36 usa
Android Studio Otter 2025.2.1 o más nuevo) y **Node 22+**.

```powershell
cd mobile
npm install
npm run build          # compila la web a mobile/dist
npx cap sync android   # sincroniza assets y plugins (NO uses "cap add": el proyecto ya existe)
npx cap open android   # abre Android Studio → Run en tu teléfono (depuración USB activada)
```

### Checklist de QA (pásalo entero antes de publicar)

- [ ] Búsqueda en cada fuente por separado y portadas de Populares.
- [ ] Ficha: fallback multi-fuente cuando una fuente no tiene capítulos.
- [ ] Lector webtoon y paginado; capítulo largo (60+ páginas) sin crash.
- [ ] Página fallida muestra «toca para reintentar» (modo avión a mitad de capítulo).
- [ ] Reanudar lectura tras matar la app (progreso + página exacta).
- [ ] Seguir/dejar de seguir; badge de capítulos nuevos; persistencia tras reinicio.
- [ ] Botón atrás: cierra lector → ficha → vuelve a Inicio → minimiza (no mata la app).
- [ ] Rotación dentro del lector sin perder página.
- [ ] Disclaimer aparece solo en el primer arranque; pestaña «Más» correcta.
- [ ] Sin franjas ni solapes con la barra de estado/navegación (notch, gestos).
- [ ] Data saver on/off.

## Firma de release (una sola vez)

1. Genera el keystore y **guárdalo fuera del repo** (y las contraseñas en un
   gestor de contraseñas; haz copia de seguridad — firma también el APK público):

```powershell
& "$env:ProgramFiles\Android\Android Studio\jbr\bin\keytool.exe" -genkeypair -v `
  -keystore $env:USERPROFILE\tintamanga-upload.keystore -alias upload `
  -keyalg RSA -keysize 2048 -validity 10000
```

2. Para compilar releases **en tu PC**: copia `android/keystore.properties.example`
   a `android/keystore.properties` y rellénalo (está gitignored).

```powershell
cd mobile\android
.\gradlew bundleRelease    # AAB → app\build\outputs\bundle\release  (para Play Console)
.\gradlew assembleRelease  # APK firmado → app\build\outputs\apk\release
```

3. Para que **GitHub Actions** firme las releases, crea estos secrets del repo
   (Settings → Secrets and variables → Actions):

| Secret | Valor |
|---|---|
| `KEYSTORE_BASE64` | resultado de `[Convert]::ToBase64String([IO.File]::ReadAllBytes("$env:USERPROFILE\tintamanga-upload.keystore")) \| Set-Clipboard` |
| `KEYSTORE_PASSWORD` | contraseña del keystore |
| `KEY_ALIAS` | `upload` |
| `KEY_PASSWORD` | contraseña de la clave |

## Publicar una versión

```powershell
git tag v1.0.0
git push origin v1.0.0
```

El workflow **Release Android** compila y crea un GitHub Release con el APK
firmado (descarga directa) y el AAB (para subir a Play Console). La versión sale
del tag: `v1.2.3` → versionName `1.2.3`, versionCode `10203`.

La página pública de descarga y la política de privacidad viven en `../docs/`.
Cuando el repo pase a público, activa GitHub Pages (Settings → Pages → Deploy
from a branch → `master`, carpeta `/docs`); quedará en
`https://gabolunn.github.io/Tinta-Manga/`.

## Desarrollo de la UI (en el navegador)

```powershell
cd mobile
npm run dev            # http://localhost:5173
```

Ojo: en el navegador las fuentes de manga fallan por CORS; es normal y **sólo
ocurre en el navegador**. En el APK real (red nativa) sí cargan.

## iOS (preparado, no activo)

El código JS no usa APIs exclusivas de Android y los 4 plugins de Capacitor
(app, preferences, status-bar y el HTTP del core) tienen soporte iOS completo;
las safe-areas CSS ya contemplan el notch. Cuando toque:

1. Hace falta un **Mac con Xcode** y cuenta **Apple Developer** (US$99/año).
2. `npm install @capacitor/ios@8 && npx cap add ios && npx cap open ios`.
3. Ajustar iconos/splash en Xcode y pasar el mismo checklist de QA.

Aviso: App Store es aún más estricta que Google Play con apps de este tipo;
revisa PLAY_STORE.md §0 antes de invertir en la cuenta de Apple.
