import { useEffect, useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { Smartphone } from 'lucide-react'
import type { StudioSession } from '../session'
import { controllerLink, serverCommand, serverUrl } from '../net/endpoint'
import { Close, type Action } from './ui'

export function PhonePairModal({ session, server, save, close, play }: {
  session: StudioSession; server: string; save: (url: string) => void; close: Action; play: (hybrid: boolean) => void
}) {
  const { bridge, code } = session
  const [custom, setCustom] = useState(server || import.meta.env.VITE_GAME_SERVER_URL || '/ws')
  const [hybrid, setHybrid] = useState(false)
  const [peer, setPeer] = useState(false)
  const [vitals, update] = useState('')
  const url = serverUrl(custom)
  useEffect(() => {
    const timer = window.setInterval(() => update(bridge.hz + ' Hz · ' + (bridge.ping ?? '—') + ' ms'), 500)
    return () => clearInterval(timer)
  }, [bridge])
  return <div className="scrim setup-scrim" data-controls><section className="modal glass phone-pair" role="dialog" aria-label="Pair phone" aria-modal="true">
    <header><div><div className="eyebrow"><i />Experimental</div><h2>Phone as racket</h2></div><Close close={close} /></header>
    <div className="qr-layout">
      <QRCodeSVG value={controllerLink(code, url)} size={166} level="M" marginSize={4} title="Scan to pair" />
      <div><small>Pairing code</small><strong>{code}</strong><span role="status">{bridge.status}</span><p>{vitals || '0 Hz · — ms'}</p></div>
    </div>
    <p>Open the same HTTPS site on both devices, then scan. A phone needs HTTPS for sensors over Wi-Fi. Localhost links only work on this computer.</p>
    <label className="relay-field">WebSocket relay<input className="field" value={custom} disabled={bridge.status !== 'Disconnected'}
      onChange={e => setCustom(e.currentTarget.value)} placeholder="/ws or wss://your-server" /></label>
    {bridge.error && <><p role="alert">{bridge.error}</p><code>{serverCommand}</code></>}
    <button className="toggle" role="switch" aria-checked={hybrid} onClick={() => setHybrid(!hybrid)}>Hybrid Mode<i /></button>
    <p>{hybrid ? 'Phone for swing and spin. Webcam for footwork.' : 'Tilt to position. Swing for spin or tap Trigger for a flat hit.'}</p>
    <button className="toggle" role="switch" aria-checked={peer} disabled={bridge.status !== 'Disconnected'} onClick={() => setPeer(!peer)}>Try direct WebRTC on LAN<i /></button>
    {bridge.paired ? <button className="primary" onClick={() => play(hybrid)}><Smartphone />{hybrid ? 'Calibrate webcam' : 'Play with phone'}</button> :
      bridge.status === 'Disconnected' ? <button className="primary" disabled={!url} onClick={() => { save(custom); bridge.connect(url, code, peer) }}>Start pairing</button> :
        <p>Open the controller link on your phone. Keep this tab open.</p>}
    {bridge.status === 'Disconnected' ? <button className="secondary" onClick={() => bridge.loopback()}>Simulate controller</button> :
      <button className="secondary" onClick={() => { bridge.close(); session.notify() }}>Disconnect</button>}
  </section></div>
}
