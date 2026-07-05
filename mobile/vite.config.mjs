import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'

// La app móvil reutiliza los componentes React del escritorio (../renderer/src)
// y sólo cambia la capa de plataforma (window.api → CapacitorHttp).
export default defineConfig({
  root: __dirname,
  plugins: [react()],
  resolve: {
    alias: {
      '@renderer': path.resolve(__dirname, '../renderer/src')
    }
  },
  server: {
    fs: { allow: [path.resolve(__dirname, '..')] }
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true
  }
})
