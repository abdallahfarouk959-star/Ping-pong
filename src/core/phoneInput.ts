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
  calibrate(reading: PhoneSensors) { this.neutral = { ...reading, acc: [...reading.acc] } }
  packet(data: PhoneSensors, time: number): SensorPacket {
    const acc = data.acc.map((v, i) => bounded(v - this.neutral.acc[i], 150)) as SensorVector
    return {
      type: 'sensor', n: ++this.sequence, time, acc, gyro: data.gyro?.map(v => bounded(v, 2600)) as SensorVector ?? null,
      roll: bounded(angleDelta(data.roll, this.neutral.roll), 180), pitch: bounded(angleDelta(data.pitch, this.neutral.pitch), 180),
      hand: this.hand, sensitivity: this.sensitivity,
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
  hand: Hand = 'Right'
  footwork?: InputProvider
  get body() { return this.footwork?.body }
  reset() {
    this.last = -1; this.age = this.target = 0
    this.detector.reset(); this.sample.swing = undefined
    this.sample.vx = this.sample.vy = this.sample.x = this.sample.y = 0
  }
  sensor(packet: SensorPacket) {
    if (packet.n <= this.last) return false
    this.last = packet.n
    this.hand = packet.hand
    this.age = 0
    const { acc, gyro, time, roll, pitch, sensitivity } = packet
    const side = packet.hand === 'Right' ? 1 : -1
    const vx = clamp((acc[0] * 0.133 + (gyro?.[2] ?? 0) * 0.0065) * sensitivity, -6, 6)
    const vy = clamp((acc[1] * 0.146 + (gyro?.[0] ?? 0) * 0.008) * sensitivity, -6, 6)
    const vz = clamp((acc[2] * 0.16 + (gyro?.[1] ?? 0) * 0.005) * sensitivity, -8, 8)
    const tilt = roll / 39 + (gyro ? 0 : acc[0] * 0.036)
    this.target = clamp(tilt * sensitivity, -1.02, 1.02)
    this.sample.y = clamp(-pitch * 0.006 * sensitivity + vy * 0.018, -0.225, 0.43)
    this.sample.vx = vx; this.sample.vy = vy
    const swing = this.detector.detect(time / 1000, this.target * side >= 0 ? 'Forehand' : 'Backhand', vx, vy, vz)
    if (swing) this.sample.swing = swing
    return true
  }
  trigger() {
    this.age = 0
    this.sample.swing = { id: this.triggerId--, spin: 'Flat', speed: 2.8, stroke: 'Forehand', vx: 0, vy: 0 }
  }
  read(dt: number) {
    this.age += dt
    if (this.age > 0.18) {
      this.sample.vx = this.sample.vy = 0
      this.sample.swing = undefined
    }
    const x = hybridX(this.target, this.body?.x)
    this.sample.x += (x - this.sample.x) * (1 - Math.exp(-dt * 27))
    return this.sample
  }
}
