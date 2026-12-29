import { AIR, HALF_L, HALF_W, RADIUS, TABLE, clamp } from './constants'
import type { BallState, InputSample, PaddleState, Swing, Vec } from './types'

export const vector = (x = 0, y = 0, z = 0): Vec => ({ x, y, z })
export const length = (v: Vec) => Math.hypot(v.x, v.y, v.z)
export const surface = TABLE.top + RADIUS
export const netHeight = surface + TABLE.net
export function createBall(): BallState {
  return { position: vector(), velocity: vector(), spin: vector() }
}
export function copyBall(to: BallState, from: BallState) {
  Object.assign(to.position, from.position)
  Object.assign(to.velocity, from.velocity)
  Object.assign(to.spin, from.spin)
}

export function integrate({ position: p, velocity: v, spin: w }: BallState, dt: number) {
  const drag = AIR.drag * length(v)
  const ax = (w.y * v.z - w.z * v.y) * AIR.magnus - drag * v.x
  const ay = (w.z * v.x - w.x * v.z) * AIR.magnus - drag * v.y - AIR.gravity
  const az = (w.x * v.y - w.y * v.x) * AIR.magnus - drag * v.z
  p.x += (v.x + ax * dt * 0.5) * dt
  p.y += (v.y + ay * dt * 0.5) * dt
  p.z += (v.z + az * dt * 0.5) * dt
  v.x += ax * dt
  v.y += ay * dt
  v.z += az * dt
  const attenuation = 1 - AIR.decay * dt
  w.x *= attenuation
  w.y *= attenuation
  w.z *= attenuation
}

export function rebound({ position: p, velocity: v, spin: w }: BallState) {
  p.y = surface + 0.00001
  v.y = Math.abs(v.y) * 0.88
  v.z -= clamp((v.z - w.x * RADIUS) * 0.105, -0.95, 0.95)
  v.x -= clamp((v.x + w.z * RADIUS) * 0.13, -0.5, 0.5)
  w.x = w.x * 0.7 + v.z * 5
  w.y *= 0.84
  w.z *= 0.7
}

// One contact per distinct gesture, measured in real seconds even during slowed workouts.
export class SwingWindow {
  private id = -1
  private age = Infinity
  private swing?: Swing
  private x = 0
  private y = 0
  private grace = 0
  get waiting() { return this.grace > 0 }
  reset() { this.grace = 0; this.age = Infinity; this.swing = undefined }
  sample(hand: Readonly<InputSample>, dt: number, dir = 1) {
    this.age += dt
    if (hand.swing && hand.swing.id !== this.id) {
      this.id = hand.swing.id
      this.age = 0
      this.swing = hand.swing
      this.x = hand.x * dir
      this.y = hand.y + 1.025
    }
  }
  cross(grace = 0.055) { this.grace = grace }
  contact(ball: Vec, paddle: Vec, dt: number, forgiveness = 0) {
    if (!this.waiting) return
    this.grace = Math.max(0, this.grace - dt)
    if (!this.swing || this.age > 0.115) return
    const atSwing = Math.hypot(this.x - ball.x, (this.y - ball.y) * 0.52)
    const atContact = Math.hypot(paddle.x - ball.x, (paddle.y - ball.y) * 0.7)
    if (Math.min(atSwing, atContact) > 0.164 + clamp(forgiveness, 0, 1) * 0.115) return
    const swing = this.swing
    this.reset()
    return swing
  }
}

export type Contact = 'table' | 'edge' | 'net' | 'cross' | 'paddle' | 'none'
export interface Sweep { t: number; kind: Contact }
const lerp = (a: number, b: number, t: number) => a + (b - a) * t

export function intersect(a: Vec, b: Vec, paddle: PaddleState | null, radius: number, hit: Sweep) {
  hit.kind = 'none'
  hit.t = 1
  const dz = b.z - a.z
  if (a.y >= surface && b.y <= surface && b.y < a.y) {
    const t = (surface - a.y) / (b.y - a.y)
    const x = Math.abs(lerp(a.x, b.x, t))
    const z = Math.abs(lerp(a.z, b.z, t))
    if (x <= HALF_W + 0.005 && z <= HALF_L + 0.005) {
      hit.t = t
      hit.kind = 'table'
    }
  }
  if (Math.min(a.y, b.y) <= surface && Math.max(a.y, b.y) >= TABLE.top - 0.06) {
    for (let axis = 0; axis < 2; axis++) {
      const extent = (axis ? HALF_W : HALF_L) + RADIUS
      const start = axis ? a.x : a.z
      const end = axis ? b.x : b.z
      if (Math.abs(start) <= extent || start === end) continue
      const t = (Math.sign(start) * extent - start) / (end - start)
      if (t < 0 || t > hit.t) continue
      const height = lerp(a.y, b.y, t)
      const other = axis ? lerp(a.z, b.z, t) : lerp(a.x, b.x, t)
      if (Math.abs(other) <= (axis ? HALF_L : HALF_W) + RADIUS && height >= TABLE.top - 0.06 && height < TABLE.top + 0.008) {
        hit.t = t
        hit.kind = 'edge'
      }
    }
  }
  if (dz && a.z * dz < 0) {
    const t = -a.z / dz
    const tn = Math.max(0, (Math.sign(a.z) * RADIUS - a.z) / dz)
    if (tn <= hit.t && Math.abs(lerp(a.x, b.x, tn)) <= HALF_W + 0.1725 && lerp(a.y, b.y, tn) <= netHeight) {
      hit.kind = 'net'
      hit.t = tn
    } else if (t <= hit.t) {
      hit.kind = 'cross'
      hit.t = t
    }
  }
  if (!paddle) return
  const { previous: q, position: r } = paddle
  const side = Math.sign(r.z)
  const before = (q.z - a.z) * side - RADIUS
  const after = (r.z - b.z) * side - RADIUS
  if (before < 0 || after > 0 || before === after) return
  const t = before / (before - after)
  if (t > hit.t) return
  const x = lerp(a.x - q.x, b.x - r.x, t)
  const y = lerp(a.y - q.y, b.y - r.y, t) * 0.89
  if (x * x + y * y <= radius * radius) {
    hit.kind = 'paddle'
    hit.t = t
  }
}

// Shoot a short trial arc to correct for drag and spin without changing the live ball.
export function drive(ball: BallState, targetX: number, targetZ: number, speed: number, trial: BallState) {
  const { position: p, velocity: v } = ball
  const dir = Math.sign(targetZ - p.z)
  const distance = Math.abs(targetZ - p.z)
  for (let attempt = 0; attempt < 9; attempt++) {
    const time = Math.expm1(AIR.drag * distance) / (speed * AIR.drag)
    v.x = (targetX - p.x) * speed / distance
    v.z = dir * speed
    v.y = ((surface - p.y) / time + 0.52 * time * (AIR.gravity + ball.spin.x * v.z * AIR.magnus)) * 1.1
    let clearance = 0
    for (let iteration = 0; iteration < 3; iteration++) {
      copyBall(trial, ball)
      const q = trial.position
      const dt = time / 36
      for (let i = 0; i < 55; i++) {
        const x = q.x, y = q.y, z = q.z
        integrate(trial, dt)
        if (z * dir <= 0 && q.z * dir >= 0) clearance = lerp(y, q.y, -z / (q.z - z)) - netHeight
        if ((q.z - targetZ) * dir >= 0) {
          const t = (targetZ - z) / (q.z - z)
          v.x += (targetX - lerp(x, q.x, t)) * speed / distance
          v.y += (surface - lerp(y, q.y, t)) * speed / distance
          break
        }
      }
    }
    if (clearance > 0.032) break
    speed *= 0.89
  }
}
