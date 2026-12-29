import { useEffect, useRef, useState } from 'react'
import { Grip, type PhoneSensors } from '../core/phoneInput'
import { GAME_BRAND } from '../core/constants'
import { ControllerBridge } from '../net/controllerBridge'
import { validCode, type SensorVector } from '../net/controllerProtocol'
import { serverUrl } from '../net/endpoint'
import './phone.css'

type Permission = { requestPermission?: () => Promise<'granted' | 'denied'> }
type Capability = 'Waiting for movement' | 'Gyro + Accelerometer' | 'Accelerometer only' | 'Trigger only'
const vector = (v: DeviceMotionEventAcceleration | null): SensorVector | null =>
  v && v.x !== null && v.y !== null && v.z !== null ? [v.x, v.y, v.z] : null

export default function PhoneController() {
  const [code, setCode] = useState(location.hash.slice('#controller='.length).toUpperCase())
  const [url, setUrl] = useState(() => new URL(location.href).searchParams.get('relay') ?? '/ws')
  const [grip] = useState(() => new Grip())
  const [hand, setHand] = useState(grip.hand)
  const [sensitivity, adjust] = useState(1)
  const [sensor, enable] = useState(false)
  const [message, setMessage] = useState('')
  const [capability, setCapability] = useState<Capability>('Trigger only')
  const [status, update] = useState('Disconnected')
  const reading = useRef<PhoneSensors>({ acc: [0,0,0], gyro: null, roll: 0, pitch: 0 })
  const buzz = useRef(true)
  const [bridge] = useState(() => new ControllerBridge({ role: 'phone', onData: data => {
    if (data.type === 'impact' && buzz.current) navigator.vibrate?.(28)
  } }))
  const connect = () => {
    if (!validCode(code)) { setMessage('Enter the six characters shown on the computer.'); return }
    bridge.connect(serverUrl(url), code, true)
    setMessage('')
  }
  useEffect(() => {
    const timer = window.setInterval(() => {
      update(bridge.error || bridge.status + (bridge.paired ? ' · ' + bridge.hz + ' Hz · ' + (bridge.ping ?? '—') + ' ms' : ''))
    }, 500)
    const hide = () => { bridge.close(); enable(false) }
    window.addEventListener('pagehide', hide)
    if (validCode(code) && url === '/ws') connect()
    return () => { clearInterval(timer); bridge.close(); window.removeEventListener('pagehide', hide) }
  }, [bridge])
  const request = async () => {
    if (!window.isSecureContext || !window.DeviceMotionEvent) {
      setMessage('Motion needs HTTPS and a supported device. Serve / Trigger still works.')
      return
    }
    try {
      const m = window.DeviceMotionEvent as unknown as Permission
      const o = window.DeviceOrientationEvent as unknown as Permission | undefined
      const [motion, orientation] = await Promise.all([m.requestPermission?.(), o?.requestPermission?.()])
      if (motion === 'denied') { setMessage('Motion permission denied. Allow access in site settings or use Trigger.'); return }
      enable(true)
      setMessage(orientation === 'denied' ? 'Tilt unavailable. Try the accelerometer or Trigger.' : 'Hold your phone upright and still, then calibrate.')
      setCapability('Waiting for movement')
    } catch { setMessage('Could not enable sensors. Check permissions or use Trigger.') }
  }
  useEffect(() => {
    if (!sensor) return
    let last = -Infinity, delivered = false, detected = false
    const orientation = (e: DeviceOrientationEvent) => {
      reading.current.pitch = e.beta ?? 0
      reading.current.roll = e.gamma ?? 0
    }
    const motion = (e: DeviceMotionEvent) => {
      const time = performance.now()
      if (time - last < 16) return
      last = time
      const raw = vector(e.accelerationIncludingGravity)
      const acceleration = vector(e.acceleration) ?? raw
      if (!acceleration) return
      const r = e.rotationRate
      const gyro: SensorVector | null = r && r.alpha !== null && r.beta !== null && r.gamma !== null ? [r.beta, r.gamma, r.alpha] : null
      if (!delivered || detected !== !!gyro) {
        detected = !!gyro; setCapability(detected ? 'Gyro + Accelerometer' : 'Accelerometer only')
      }
      reading.current.acc = acceleration
      reading.current.gyro = gyro
      if (!gyro && raw) {
        reading.current.roll = Math.atan2(raw[0], Math.hypot(raw[1], raw[2])) * 180 / Math.PI
        reading.current.pitch = Math.atan2(raw[2], Math.hypot(raw[0], raw[1])) * 180 / Math.PI
      }
      if (!delivered) grip.calibrate(reading.current)
      delivered = true
      bridge.send(grip.packet(reading.current, time))
    }
    window.addEventListener('deviceorientation', orientation)
    window.addEventListener('devicemotion', motion)
    const check = window.setTimeout(() => {
      if (!delivered) { setCapability('Trigger only'); setMessage('No motion samples received. Use Trigger or check sensor access.') }
    }, 3500)
    return () => {
      clearTimeout(check)
      window.removeEventListener('devicemotion', motion)
      window.removeEventListener('deviceorientation', orientation)
    }
  }, [sensor, bridge, grip])
  return <main className="companion">
    <header><strong>{GAME_BRAND}</strong><span>Racket · {code}</span></header>
    <p className="safety">Keep a firm grip / wrist strap — never swing near people or screens.</p>
    <div className="phone-state" role="status">{status}<small>{capability}</small></div>
    {!bridge.paired && <div className="phone-connect">
      <input className="field" aria-label="Pairing code" value={code} maxLength={6} onChange={e => setCode(e.currentTarget.value.toUpperCase())} />
      <input className="field" aria-label="Relay address" value={url} onChange={e => setUrl(e.currentTarget.value)} />
      <button className="secondary" onClick={connect}>Connect</button>
    </div>}
    {sensor ? <button className="secondary" onClick={() => { grip.calibrate(reading.current); setMessage('Grip centered. Tilt sideways to aim and swing to return.') }}>Calibrate Grip</button> :
      <button className="primary" onClick={request}>Enable Motion Sensors</button>}
    {message && <p>{message}</p>}
    <div className="choice" role="group" aria-label="Racket hand">{(['Left','Right'] as const).map(h => <button key={h} aria-pressed={hand === h}
      onClick={() => { grip.hand = h; setHand(h) }}>{h} hand</button>)}</div>
    <label className="slider">Sensitivity<output>{sensitivity.toFixed(1)}×</output><input type="range" min="0.5" max="2" step="0.1" value={sensitivity}
      onChange={e => { grip.sensitivity = e.currentTarget.valueAsNumber; adjust(grip.sensitivity) }} /></label>
    {'vibrate' in navigator && <label className="vibrate">Haptic feedback<input type="checkbox" defaultChecked onChange={e => { buzz.current = e.currentTarget.checked }} /></label>}
    <button className="primary trigger" disabled={!bridge.paired} onClick={() => bridge.send({ type: 'trigger' })}>Serve / Trigger</button>
    <a href={location.pathname} onClick={() => bridge.close()}>Leave controller</a>
  </main>
}
