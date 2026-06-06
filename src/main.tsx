import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { Capacitor } from '@capacitor/core'
import './index.css'
import App from './App.tsx'

declare const __APP_VERSION__: string

const APP_VERSION = typeof __APP_VERSION__ === 'string' && __APP_VERSION__ ? __APP_VERSION__ : '0.0.0'

const cleanupNativePwaCache = async (): Promise<boolean> => {
  if (!Capacitor.isNativePlatform()) return false
  const cleanupSessionKey = `amanInvoice:nativePwaCacheChecked:${APP_VERSION}`
  if (sessionStorage.getItem(cleanupSessionKey)) return false

  sessionStorage.setItem(cleanupSessionKey, '1')

  const registrations = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistrations() : []
  const cacheNames = 'caches' in window ? await caches.keys() : []

  await Promise.all([
    ...registrations.map((registration) => registration.unregister()),
    ...cacheNames.map((cacheName) => caches.delete(cacheName)),
  ])

  if (registrations.length || cacheNames.length) {
    window.location.reload()
    return true
  }

  return false
}

const renderApp = () => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
}

void cleanupNativePwaCache()
  .then((reloadStarted) => {
    if (!reloadStarted) renderApp()
  })
  .catch(renderApp)
