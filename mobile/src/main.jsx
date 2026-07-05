import React from 'react'
import { createRoot } from 'react-dom/client'
import api from './api.js'

// Instala la interfaz de plataforma antes de montar la UI (que la usa).
window.api = api

import '@renderer/styles.css'
import './mobile.css'
import { AppProvider } from '@renderer/store.jsx'
import App from './App.jsx'

// Barra de estado de Android acorde al tema.
import { StatusBar, Style } from '@capacitor/status-bar'
StatusBar.setStyle({ style: Style.Dark }).catch(() => {})
StatusBar.setBackgroundColor({ color: '#14100b' }).catch(() => {})

createRoot(document.getElementById('root')).render(
  <AppProvider>
    <App />
  </AppProvider>
)
