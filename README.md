# KindleHub

App de escritorio (Windows/Mac) para **buscar, leer y descargar manga** en español.

Versión open source, enfocada en lo esencial: búsqueda, lector integrado, descarga local y conversión a PDF (sin instalar nada extra).

## Funciones

- **Manga** — búsqueda en varias fuentes, lector en streaming, descarga de capítulos.
- **Biblioteca local** — capítulos descargados, con vista previa integrada.
- **Conversión** — CBZ → PDF integrado; MOBI/AZW3 opcional con [Calibre](https://calibre-ebook.com/download).
- **Seguimiento** — series favoritas y aviso de capítulos nuevos.

## Requisitos

- **Node.js 18+** — https://nodejs.org
- **Calibre** (opcional) — solo si quieres MOBI/AZW3 en lugar de PDF

## Desarrollo

```bash
npm install
npm run dev
```

## Compilar instalador

```bash
npm run dist:win     # Windows (NSIS)
npm run dist         # plataforma actual
```

## Estructura

```
kindlehub/
├── main/        # Electron (ventana, IPC)
├── renderer/    # Interfaz React
├── services/    # APIs, descarga, conversión
└── package.json
```

## Licencia

MIT — ver [LICENSE](LICENSE).
