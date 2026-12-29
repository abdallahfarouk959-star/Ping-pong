import { useEffect, useState } from 'react'
import { Maximize, Minimize } from 'lucide-react'
import { IconButton } from './ui'

export function FullscreenButton() {
  const [active, setActive] = useState(!!document.fullscreenElement)
  const [error, setError] = useState('')
  useEffect(() => {
    const change = () => { setActive(!!document.fullscreenElement); setError('') }
    document.addEventListener('fullscreenchange', change)
    return () => document.removeEventListener('fullscreenchange', change)
  }, [])
  return <span className="fullscreen-control"><IconButton label={active ? 'Exit fullscreen' : 'Enter fullscreen'} pressed={active}
    onClick={() => void toggleFullscreen().catch(() => setError('Fullscreen unavailable in this browser.'))}>
    {active ? <Minimize /> : <Maximize />}
  </IconButton>{error && <small role="status">{error}</small>}</span>
}

export async function toggleFullscreen() {
  if (document.fullscreenElement) await document.exitFullscreen()
  else await document.documentElement.requestFullscreen()
}
