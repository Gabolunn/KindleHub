# KindleHub

App de escritorio (Windows/Mac) para **buscar, descargar, convertir y enviar** manga y libros a tu Kindle.

## Funciones

- **Manga** — búsqueda en MangaDex, descarga de capítulos en CBZ y conversión automática a formato Kindle.
- **Libros** — búsqueda en Project Gutenberg (vía Gutendex) y Open Library, descarga directa en EPUB/PDF.
- **Carpeta de importación (watch folder)** — suelta cualquier EPUB/PDF/CBZ/CBR/MOBI y se convierte y registra solo.
- **Envío al Kindle** — por email (SMTP) o exportando a carpeta para USB.
- **Biblioteca local** — todo lo descargado/importado, con su estado (descargado, convertido, enviado).

## Requisitos

1. **Node.js 18+** — https://nodejs.org
2. **Calibre** (para conversión de formatos) — https://calibre-ebook.com/download
   - La app busca `ebook-convert` en el PATH y en las rutas habituales de instalación.

## Puesta en marcha (desarrollo)

```bash
npm install
npm run dev
```

## Compilar instalador

```bash
npm run dist:win     # Windows (NSIS)
npm run dist         # plataforma actual
```

## Configuración inicial (dentro de la app → Ajustes)

1. **Email de tu Kindle** (Amazon → Dispositivos → tu Kindle, p. ej. `tunombre@kindle.com`).
2. **SMTP** para el envío. Con Gmail:
   - Servidor: `smtp.gmail.com`, Puerto: `587`
   - Usuario: tu correo de Gmail
   - Contraseña: una **contraseña de aplicación** (https://myaccount.google.com/apppasswords)
   - El remitente debe estar en la lista de **correos aprobados** de Amazon.
3. **Carpeta de importación** opcional para el watch folder.

> La contraseña SMTP se guarda **cifrada** con `safeStorage` de Electron.

## Estructura

```
kindlehub/
├── main/        # Proceso principal de Electron (ventana, IPC)
├── renderer/    # Interfaz React
├── services/    # Lógica: APIs, descarga, conversión, email, watch folder
├── public/
└── package.json
```

## Notas

- La búsqueda de Project Gutenberg usa la API JSON **Gutendex** (`gutendex.com`).
- En Open Library, la descarga directa solo está disponible para obras de dominio
  público alojadas en Internet Archive; el resto enlaza a su ficha.
- KindleHub **no** se conecta a sitios como Anna's Archive o LibGen: para eso usa la
  carpeta de importación (descargas el archivo por tu cuenta y lo sueltas ahí).
