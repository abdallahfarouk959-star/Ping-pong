import { clamp } from './constants'
import { LandmarkFilter } from './filters'
import type { InputProvider } from './input'
import type { Hand, InputSample, Spin, Stroke, Swing } from './types'

export interface Landmark { x: number; y: number; z?: number; visibility?: number }
export type PoseFrame = { time: number; points: Landmark[]; world?: Landmark[] }
export const joints = [11, 12, 13, 14, 15, 16, 23, 24] as const
export const bones = [[11,12], [11,13], [13,15], [12,14], [14,16], [11,23], [12,24], [23,24]] as const
const confidence = (p?: Landmark) => p && Number.isFinite(p.x) && Number.isFinite(p.y) ? p.visibility ?? 1 : 0
const inFrame = (p: Landmark) => confidence(p) >= 0.54 && p.x > 0.025 && p.x < 0.975 && p.y > 0.025 && p.y < 0.975
export function insideGuide(points: Landmark[]) {
  if (!joints.every(i => inFrame(points[i]))) return false
  const width = Math.abs(points[12].x - points[11].x)
  const center = (points[11].x + points[12].x) / 2
  return width >= 0.085 && width <= 0.38 && Math.abs(center - 0.5) < 0.16 && points[23].y > points[11].y + 0.1
}

export class Calibration {
  private first = -1
  private previous = -1
  private x = 0
  private y = 0
  private width = 0
  private samples = 0
  progress = 0

  add(frame: PoseFrame, lit: boolean) {
    const { points: p, time } = frame
    if (!lit || !insideGuide(p) || time - this.previous > 0.5) {
      this.first = -1
      this.x = this.y = this.width = this.samples = this.progress = 0
      if (!lit || !insideGuide(p)) return false
    }
    if (this.first < 0) this.first = time
    this.previous = time
    this.width += Math.abs(p[12].x - p[11].x)
    this.x += (p[11].x + p[12].x + p[23].x + p[24].x) / 4
    this.y += (p[11].y + p[12].y) / 2
    this.samples++
    this.progress = clamp((time - this.first) / 5, 0, 1)
    return this.progress === 1
  }
  profile() {
    if (!this.samples) throw new Error('Stand inside the guide first.')
    return { x: this.x / this.samples, y: this.y / this.samples, width: this.width / this.samples }
  }
}

export function spinFromVelocity(vx: number, vy: number): Spin {
  if (Math.abs(vy) > Math.max(0.38, Math.abs(vx) * 0.67)) return vy > 0 ? 'Topspin' : 'Slice'
  return Math.abs(vx) > 0.52 ? 'Sidespin' : 'Flat'
}

export class SwingDetector {
  private sequence = 0
  private lastStroke = -Infinity
  private armed = true
  private current?: Swing
  detect(time: number, stroke: Stroke, vx: number, vy: number, vz: number): Swing | undefined {
    const speed = Math.min(13, Math.hypot(vx, vy, vz))
    if (speed < 0.42) this.armed = true
    if (!this.armed && this.current && time - this.lastStroke < 0.115 && speed > this.current.speed) {
      Object.assign(this.current, { speed, vx, vy, spin: spinFromVelocity(vx, vy) })
      return this.current
    }
    if (!this.armed || speed < 0.77 || time - this.lastStroke < 0.24) return
    this.armed = false
    this.lastStroke = time
    this.current = { id: ++this.sequence, stroke, spin: spinFromVelocity(vx, vy), speed, vx, vy }
    return this.current
  }
  reset() { this.armed = true; this.lastStroke = -Infinity }
}

export class PoseInputProvider implements InputProvider {
  forgiveness = 0.65
  confidence = 0
  get hitWindow() { return this.tracked && this.previous - this.swingAt <= 0.14 }
  private swingAt = -Infinity
  readonly body = { x: 0, y: 0 }
  readonly sample: InputSample = { x: 0, y: 0, vx: 0, vy: 0, pressed: false }
  readonly scaleFactor: number
  readonly detector = new SwingDetector()
  private filters = Array.from({ length: 25 }, (_, i) => new LandmarkFilter(i < 13 || i > 16 ? 1.1 : 2.4, i < 13 || i > 16 ? 8 : 18))
  private depth = new LandmarkFilter(1.6, 6)
  private lastX = 0
  private lastY = 0
  private lastZ: number | undefined
  private previous = -Infinity
  private validAt = -Infinity
  tracked = false
  stroke: Stroke = 'Forehand'

  constructor(readonly hand: Hand, private home: { x: number; y: number; width: number }) {
    this.scaleFactor = 0.42 / clamp(home.width, 0.07, 0.55)
  }
  missing(time: number) { return time - this.validAt > 2.5 }
  read() { return this.sample }
  ingest({ time, points, world }: PoseFrame) {
    if (!Number.isFinite(time) || time <= this.previous) return
    const wrist = this.hand === 'Right' ? 16 : 15
    const elbow = wrist - 2, shoulder = wrist - 4
    const s = this.sample
    s.swing = undefined
    this.confidence = Math.min(...[11,12,23,24,wrist,elbow].map(i => confidence(points[i])))
    if (![11,12,23,24].every(i => confidence(points[i]) >= 0.45) || ![wrist,elbow].every(i => confidence(points[i]) >= 0.4 && points[i].x > -0.12 && points[i].x < 1.12 && points[i].y > -0.12 && points[i].y < 1.12)) {
      this.tracked = false
      s.vx = s.vy = 0
      this.previous = -Infinity
      return
    }
    this.tracked = true
    this.validAt = time
    const dt = time - this.previous
    this.previous = time
    for (const i of joints) if (points[i]) this.filters[i].filter(points[i], time)
    const f = this.filters
    const cx = (f[11].value.x + f[12].value.x + f[23].value.x + f[24].value.x) / 4
    const cy = (f[11].value.y + f[12].value.y) / 2
    const w = f[wrist].value, e = f[elbow].value
    const k = this.scaleFactor
    this.body.x = clamp((cx - this.home.x) * k, -0.95, 0.95)
    this.body.y = clamp((this.home.y - cy) * k * 0.75, -0.34, 0.22)
    const reach = (w.x - cx) * k
    this.stroke = (this.hand === 'Right' ? reach : -reach) >= 0 ? 'Forehand' : 'Backhand'
    const armReach = 0.315 + clamp(this.forgiveness, 0, 1) * 0.18
    s.x = clamp(this.body.x + clamp(reach * 0.91, -armReach, armReach), -1.08, 1.08)
    s.y = clamp((this.home.y - w.y) * k * 0.75 + 0.225, -0.23, 0.405)
    const x = ((w.x - cx) * 0.8 + (e.x - cx) * 0.2) * k
    const y = ((cy - w.y) * 0.8 + (cy - e.y) * 0.2) * k * 0.75
    let z: number | undefined
    if (world && confidence(world[wrist]) > 0.76 && confidence(world[shoulder]) > 0.76 &&
      Number.isFinite(world[wrist].z) && Number.isFinite(world[shoulder].z)) {
      z = this.depth.filter({ x: 0, y: 0, z: world[wrist].z! - world[shoulder].z! }, time).z
    }
    if (dt > 0.002 && dt < 0.18) {
      s.vx = clamp((x - this.lastX) / dt, -6, 6)
      s.vy = clamp((y - this.lastY) / dt, -6, 6)
      const vz = z !== undefined && this.lastZ !== undefined ? clamp((this.lastZ - z) / dt, -7, 7) : 0
      s.swing = this.detector.detect(time, this.stroke, s.vx, s.vy, vz)
      if (s.swing) this.swingAt = time
    } else {
      this.detector.reset()
      s.vx = s.vy = 0
    }
    this.lastX = x; this.lastY = y; this.lastZ = z
    return s.swing
  }
}
