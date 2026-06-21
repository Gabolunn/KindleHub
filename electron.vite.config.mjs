import { resolve } from 'path'
import { defineConfig, externalizeDepsPlugin } from 'electron-vite'
import react from '@vitejs/plugin-react'

// Configuración de electron-vite.
// Mantiene la estructura del proyecto: main/, renderer/, services/
export default defineConfig({
  main: {
    plugins: [externalizeDepsPlugin()],
    build: {
      outDir: 'out/main',
      lib: {
        entry: resolve('main/index.js'),
        formats: ['cjs']
      },
      rollupOptions: {
        output: { entryFileNames: 'index.js' }
      }
    }
  },
  preload: {
    plugins: [externalizeDepsPlugin()],
    build: {
      outDir: 'out/preload',
      lib: {
        entry: resolve('main/preload.js'),
        formats: ['cjs']
      },
      rollupOptions: {
        output: { entryFileNames: 'preload.js' }
      }
    }
  },
  renderer: {
    root: resolve('renderer'),
    build: {
      outDir: 'out/renderer',
      rollupOptions: {
        input: resolve('renderer/index.html')
      }
    },
    plugins: [react()]
  }
})
