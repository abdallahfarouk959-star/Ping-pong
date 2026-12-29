import { lazy, Suspense, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { ErrorBoundary } from './components/ErrorBoundary'
import './style.css'

const Studio = lazy(() => import('./App'))
const Controller = lazy(() => import('./components/PhoneController'))
function Routes() {
  const [hash, setHash] = useState(location.hash)
  useEffect(() => {
    const change = () => setHash(location.hash)
    window.addEventListener('hashchange', change)
    return () => window.removeEventListener('hashchange', change)
  }, [])
  useEffect(() => {
    if (!hash.startsWith('#controller=') && import.meta.env.PROD && 'serviceWorker' in navigator) {
      void navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => {})
    }
  }, [hash])
  return <Suspense fallback={<div className="boot" role="status">Loading…</div>}>
    {hash.startsWith('#controller=') ? <Controller key={hash} /> : <Studio />}
  </Suspense>
}
createRoot(document.getElementById('root')!).render(<ErrorBoundary><Routes /></ErrorBoundary>)
