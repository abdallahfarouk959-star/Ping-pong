import { useEffect, useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { Smartphone } from 'lucide-react'
import type { StudioSession } from '../session'
import { controllerLink, serverCommand, serverUrl } from '../net/endpoint'
import { Close, type Action } from './ui'

export function PhonePairModal({ session, server, save, close, play, online }: {
  session: StudioSession; server: string; save: (url: string) => void; close: Action; play: (hybrid: boolean) => void; online: Action
}) {
  const { bridge, code } = session
  const [custom, setCustom] = useState(server || import.meta.env.VITE_GAME_SERVER_URL || '/ws')
  const [hybrid, setHybrid] = useState(false)
  const [peer, setPeer] = useState(true)
  const [vitals, update] = useState('')
  const url = serverUrl(custom)
  useEffect(() => {
    const timer = window.setInterval(() => update(bridge.hz + ' Hz · RTT ' + (bridge.ping ?? '—') + ' ms · X ' + bridge.axes.roll.toFixed(1) + '° · Y ' + bridge.axes.pitch.toFixed(1) + '° · impulse ' + bridge.axes.impulse.toFixed(2)), 200)
    return () => clearInterval(timer)
  }, [bridge])
  return <div className="scrim setup-scrim" data-controls><section className="modal glass phone-pair" role="dialog" aria-label="Pair phone" aria-modal="true">
    <header><div><div className="eyebrow"><i />Experimental</div><h2>Phone as racket</h2></div><Close close={close} /></header>
    <div className="qr-layout">
      <QRCodeSVG value={controllerLink(code, url)} size={166} level="M" marginSize={4} title="Scan to pair" />
      <div><small>Pairing code</small><strong>{code}</strong><span className="pair-badge" data-waiting={bridge.status === 'Waiting'} role="status">{bridge.status === 'Disconnected' ? 'Host not waiting — start pairing below' : bridge.status === 'Waiting' ? 'Waiting — scan now' : bridge.status}</span><p className="axis-readout">{vitals || '0 Hz · RTT — ms · X 0° · Y 0°'}</p></div>
    </div>
    <p>Open the same HTTPS site on both devices, then scan. A phone needs HTTPS for sensors over Wi-Fi. Localhost links only work on this computer.</p>
    <label className="relay-field">WebSocket relay<input className="field" value={custom} disabled={bridge.status !== 'Disconnected'}
      onChange={e => setCustom(e.currentTarget.value)} placeholder="/ws or wss://your-server" /></label>
    {bridge.error && <><p role="alert">{bridge.error}</p><code>{serverCommand}</code></>}
    <button className="toggle" role="switch" aria-checked={hybrid} onClick={() => setHybrid(!hybrid)}>Hybrid Mode<i /></button>
    <p>{hybrid ? 'Phone for swing and spin. Webcam for footwork.' : 'Swing Assist auto-positions by default. Select Manual Tilt on the phone for advanced aiming. Swing forward or tap Trigger for a flat hit.'}</p>
    <button className="toggle" role="switch" aria-checked={peer} disabled={bridge.status !== 'Disconnected'} onClick={() => setPeer(!peer)}>Try direct WebRTC on LAN<i /></button>
    <p className="connection-note">Best latency: both devices on the same Wi-Fi with direct LAN WebRTC enabled. A trycloudflare.com relay travels over the internet and adds latency. HTTPS is still required for phone sensors. “Peer” confirms a direct connection; “Relay” uses the server.</p>
    {bridge.paired ? <button className="primary" onClick={() => play(hybrid)}><Smartphone />{hybrid ? 'Calibrate webcam' : 'Play with phone'}</button> :
      bridge.status === 'Disconnected' ? <button className="primary" disabled={!url} onClick={() => { save(custom); bridge.connect(url, code, peer) }}>Start pairing</button> :
        <p>Open the controller link on your phone. Keep this tab open.</p>}
    {bridge.paired && !hybrid && bridge.status !== 'Loopback' && <button className="secondary" onClick={online}>Use in online match</button>}
    {bridge.status === 'Disconnected' ? <button className="secondary" onClick={() => bridge.loopback()}>Simulate controller</button> :
      <button className="secondary" onClick={() => { bridge.close(); session.notify() }}>Disconnect</button>}
  </section></div>
}
