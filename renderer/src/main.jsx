import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import { AppProvider } from './store.jsx'
import './styles.css'

// Límite de errores: si algún componente falla, muestra el error en pantalla
// (visible y recargable) en vez de dejar la app en blanco/inservible.
class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props)
    this.state = { error: null }
  }
  static getDerivedStateFromError(error) {
    return { error }
  }
  componentDidCatch(error, info) {
    console.error('UI error:', error, info)
  }
  render() {
    if (this.state.error) {
      return (
        <div style={{ padding: 30, fontFamily: 'Segoe UI, sans-serif', color: '#f3ede2', background: '#1b1712', minHeight: '100vh' }}>
          <h2 style={{ color: '#e08a72' }}>Ups, algo falló en la interfaz</h2>
          <p style={{ color: '#9a8f7f' }}>Copia este mensaje y pásamelo para arreglarlo:</p>
          <pre style={{ whiteSpace: 'pre-wrap', color: '#e08a72', background: '#211a12', padding: 16, borderRadius: 8, fontSize: 12, maxHeight: '50vh', overflow: 'auto' }}>
            {String(this.state.error?.stack || this.state.error)}
          </pre>
          <button
            onClick={() => window.location.reload()}
            style={{ marginTop: 14, padding: '10px 20px', background: '#d9492b', color: '#fff', border: 'none', borderRadius: 8, cursor: 'pointer' }}
          >
            Recargar
          </button>
        </div>
      )
    }
    return this.props.children
  }
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ErrorBoundary>
      <AppProvider>
        <App />
      </AppProvider>
    </ErrorBoundary>
  </React.StrictMode>
)
