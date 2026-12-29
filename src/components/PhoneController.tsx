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
  const [sensitivity, adjust] = useState(grip.sensitivity)
  const [assist, setAssist] = useState(grip.assist)
  const [invert, setInvert] = useState(grip.invert)
  const [deadzone, setDeadzone] = useState(grip.deadzone)
  const [sensor, enable] = useState(false)
  const [message, setMessage] = useState('')
  const [capability, setCapability] = useState<Capability>('Trigger only')
  const [status, update] = useState('Disconnected')
  const reading = useRef<PhoneSensors>({ acc: [0,0,0], gyro: null, roll: 0, pitch: 0 })
  const buzz = useRef(true)
  const live = useRef<HTMLDivElement>(null)
  const arrow = useRef<HTMLSpanElement>(null)
  const impulse = useRef<HTMLMeterElement>(null)
  const hitAt = useRef(0)
  const [bridge] = useState(() => new ControllerBridge({ role: 'phone', onData: data => {
    if (data.type === 'impact') { hitAt.current = performance.now(); if (buzz.current) navigator.vibrate?.(28) }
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
    const feedback = window.setInterval(() => { if (live.current) live.current.dataset.hit = String(performance.now() - hitAt.current < 180) }, 50)
    const hide = () => { bridge.close(); enable(false) }
    window.addEventListener('pagehide', hide)
    if (validCode(code)) connect()
    return () => { clearInterval(timer); clearInterval(feedback); bridge.close(); window.removeEventListener('pagehide', hide) }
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
    let last = -Infinity, delivered = false, detected = false, hasOrientation = false
    const orientation = (e: DeviceOrientationEvent) => {
      hasOrientation = e.beta !== null && e.gamma !== null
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
      if (!hasOrientation && raw) {
        reading.current.roll = Math.atan2(raw[0], Math.hypot(raw[1], raw[2])) * 180 / Math.PI
        reading.current.pitch = Math.atan2(raw[2], Math.hypot(raw[0], raw[1])) * 180 / Math.PI
      }
      if (!delivered && !grip.calibrated) grip.calibrate(reading.current)
      delivered = true
      const packet = grip.packet(reading.current, time)
      if (arrow.current) arrow.current.style.transform = 'rotate(' + packet.roll + 'deg)'
      if (impulse.current) impulse.current.value = Math.max(0, -packet.acc[2] * 0.16 * packet.sensitivity)
      bridge.send(packet)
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
    <div className="phone-feedback" ref={live} aria-label="Live racket feedback"><span className="orientation-arrow" ref={arrow}>↑</span>
      <label>Forward swing impulse<meter ref={impulse} min={0} max={2.4} low={0.65} high={1.3} optimum={1.5} defaultValue={0} /></label><b>HIT</b></div>
    {sensor ? <button className="secondary" onClick={() => { grip.calibrate(reading.current); setMessage('Neutral saved. Hold screen toward you; swing away from the screen toward the table.') }}>Calibrate Neutral Grip</button> :
      <button className="primary" onClick={request}>Enable Motion Sensors</button>}
    {message && <p>{message}</p>}
    <div className="choice" role="group" aria-label="Racket hand">{(['Left','Right'] as const).map(h => <button key={h} aria-pressed={hand === h}
      onClick={() => { grip.hand = h; grip.persist(); setHand(h) }}>{h} hand</button>)}</div>
    <div className="choice" role="group" aria-label="Phone positioning">{(['Swing Assist', 'Manual Tilt'] as const).map(mode => <button key={mode} aria-pressed={assist === (mode === 'Swing Assist')}
      onClick={() => { grip.assist = mode === 'Swing Assist'; grip.persist(); setAssist(grip.assist) }}>{mode}</button>)}</div>
    <p>{assist ? 'Auto-position follows the incoming ball. Focus on timing, angle and spin.' : 'Tilt left and right to position the racket.'} Forward impulse must cross the meter threshold. Allow 0.3 s between swings.</p>
    <label className="vibrate">Invert Left/Right<input type="checkbox" checked={invert} onChange={e => { grip.invert = e.currentTarget.checked; grip.persist(); setInvert(grip.invert) }} /></label>
    <label className="slider">Sensitivity<output>{sensitivity.toFixed(1)}×</output><input type="range" min="0.5" max="2" step="0.1" value={sensitivity}
      onChange={e => { grip.sensitivity = e.currentTarget.valueAsNumber; grip.persist(); adjust(grip.sensitivity) }} /></label>
    <label className="slider">Deadzone<output>{deadzone}°</output><input type="range" min="0" max="15" step="1" value={deadzone}
      onChange={e => { grip.deadzone = e.currentTarget.valueAsNumber; grip.persist(); setDeadzone(grip.deadzone) }} /></label>
    {'vibrate' in navigator && <label className="vibrate">Haptic feedback<input type="checkbox" defaultChecked onChange={e => { buzz.current = e.currentTarget.checked }} /></label>}
    <button className="primary trigger" disabled={!bridge.paired} onClick={() => bridge.send({ type: 'trigger' })}>Serve / Trigger</button>
    <a href={location.pathname} onClick={() => bridge.close()}>Leave controller</a>
  </main>
}
