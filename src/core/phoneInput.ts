import { clamp } from './constants'
import type { InputProvider } from './input'
import { SwingDetector } from './poseInput'
import type { Hand, InputSample } from './types'
import type { SensorPacket, SensorVector } from '../net/controllerProtocol'

export function angleDelta(value: number, origin: number) { return ((value - origin + 540) % 360) - 180 }
const bounded = (v: number, max: number) => Number.isFinite(v) ? clamp(v, -max, max) : 0
export interface PhoneSensors { acc: SensorVector; gyro: SensorVector | null; roll: number; pitch: number }
export class Grip {
  private neutral: PhoneSensors = { acc: [0,0,0], gyro: null, roll: 0, pitch: 0 }
  private sequence = 0
  hand: Hand = 'Right'
  sensitivity = 1
  assist = true
  invert = false
  deadzone = 4
  calibrated = false
  constructor() {
    try {
      const stored: unknown = JSON.parse(localStorage.getItem('velox-phone-grip') ?? 'null')
      if (!stored || typeof stored !== 'object') return
      if ('sensitivity' in stored && typeof stored.sensitivity === 'number' && Number.isFinite(stored.sensitivity)) this.sensitivity = clamp(stored.sensitivity, 0.5, 2)
      if ('deadzone' in stored && typeof stored.deadzone === 'number' && Number.isFinite(stored.deadzone)) this.deadzone = clamp(stored.deadzone, 0, 15)
      if ('invert' in stored) this.invert = stored.invert === true
      if ('assist' in stored) this.assist = stored.assist !== false
      if ('hand' in stored && stored.hand === 'Left') this.hand = 'Left'
      if ('neutral' in stored && stored.neutral && typeof stored.neutral === 'object') {
        const n = stored.neutral
        if ('roll' in n && typeof n.roll === 'number' && Number.isFinite(n.roll) && 'pitch' in n && typeof n.pitch === 'number' && Number.isFinite(n.pitch) &&
          'acc' in n && Array.isArray(n.acc) && n.acc.length === 3 && n.acc.every(v => typeof v === 'number' && Number.isFinite(v))) {
          this.neutral = { roll: n.roll, pitch: n.pitch, gyro: null, acc: [n.acc[0] as number, n.acc[1] as number, n.acc[2] as number] }
          this.calibrated = true
        }
      }
    } catch {}
  }
  persist() {
    try { localStorage.setItem('velox-phone-grip', JSON.stringify({ sensitivity: this.sensitivity, assist: this.assist, invert: this.invert, deadzone: this.deadzone, hand: this.hand, neutral: this.neutral })) } catch {}
  }
  calibrate(reading: PhoneSensors) { this.neutral = { ...reading, acc: [...reading.acc] }; this.calibrated = true; this.persist() }
  packet(data: PhoneSensors, time: number): SensorPacket {
    const acc = data.acc.map((v, i) => bounded(v - this.neutral.acc[i], 150)) as SensorVector
    const direction = this.invert ? -1 : 1
    const roll = angleDelta(data.roll, this.neutral.roll)
    acc[0] *= direction
    const gyro = data.gyro?.map(v => bounded(v, 2600)) as SensorVector | undefined
    if (gyro) gyro[2] *= direction
    return {
      type: 'sensor', n: ++this.sequence, time, acc, gyro: gyro ?? null,
      roll: bounded(Math.sign(roll) * Math.max(0, Math.abs(roll) - this.deadzone) * direction, 180), pitch: bounded(angleDelta(data.pitch, this.neutral.pitch), 180),
      hand: this.hand, sensitivity: this.sensitivity,
      assist: this.assist,
    }
  }
}
export function hybridX(racket: number, footwork?: number) {
  return footwork === undefined ? racket : clamp(footwork + clamp(racket, -0.32, 0.32), -1.05, 1.05)
}
export class PhoneInputProvider implements InputProvider {
  private sample: InputSample = { x: 0, y: 0, vx: 0, vy: 0, pressed: false }
  private detector = new SwingDetector()
  private last = -1
  private age = 0
  private target = 0
  private triggerId = -2
  private lastSwing = -Infinity
  private guided = 0
  assist = true
  readonly feedback = { roll: 0, pitch: 0, impulse: 0 }
  hand: Hand = 'Right'
  footwork?: InputProvider
  get body() { return this.footwork?.body }
  reset() {
    this.last = -1; this.age = this.target = 0
    this.detector.reset(); this.sample.swing = undefined
    this.lastSwing = -Infinity; this.guided = 0; this.sample.pressed = false
    this.sample.vx = this.sample.vy = this.sample.x = this.sample.y = 0
  }
  sensor(packet: SensorPacket) {
    if (packet.n <= this.last) return false
    this.last = packet.n
    this.hand = packet.hand
    this.assist = packet.assist !== false
    this.age = 0
    const { acc, gyro, time, roll, pitch, sensitivity } = packet
    const side = packet.hand === 'Right' ? 1 : -1
    const vx = clamp((acc[0] * 0.133 + (gyro?.[2] ?? 0) * 0.0065) * sensitivity, -6, 6)
    const vy = clamp((acc[1] * 0.146 + (gyro?.[0] ?? 0) * 0.008) * sensitivity, -6, 6)
    const vz = clamp((acc[2] * 0.16 + (gyro?.[1] ?? 0) * 0.005) * sensitivity, -8, 8)
    const forward = -acc[2] * 0.16 * sensitivity
    Object.assign(this.feedback, { roll, pitch, impulse: clamp(forward / 2.4, 0, 1) })
    const tilt = roll / 39 + (gyro ? 0 : acc[0] * 0.036)
    this.target = clamp(tilt * sensitivity, -1.02, 1.02)
    this.sample.y = this.assist ? 0.04 : clamp(-pitch * 0.006 * sensitivity, -0.225, 0.43)
    this.sample.vx = vx; this.sample.vy = vy
    const intent = forward >= 0.65 && time - this.lastSwing >= 300
    const swing = this.detector.detect(time / 1000, this.target * side >= 0 ? 'Forehand' : 'Backhand', intent ? vx : 0, intent ? vy : 0, intent ? vz : 0)
    if (intent && swing) {
      this.sample.swing = { ...swing }
      this.lastSwing = time
    }
    return true
  }
  trigger() {
    this.age = 0
    this.sample.swing = { id: this.triggerId--, spin: 'Flat', speed: 2.8, stroke: 'Forehand', vx: 0, vy: 0 }
  }
  guide(x: number, incoming: boolean, dt: number) {
    if (this.assist && !this.footwork) this.guided += (clamp(incoming ? x : 0, -1.02, 1.02) - this.guided) * (1 - Math.exp(-dt * (incoming ? 14 : 3)))
  }
  read(dt: number) {
    this.age += dt
    if (this.age > 0.18) {
      this.sample.vx = this.sample.vy = 0
      this.sample.swing = undefined
    }
    const x = hybridX(this.assist && !this.footwork ? this.guided : this.target, this.body?.x)
    this.sample.x += (x - this.sample.x) * (1 - Math.exp(-dt * 27))
    return this.sample
  }
}
