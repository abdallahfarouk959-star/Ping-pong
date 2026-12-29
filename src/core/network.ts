import type { InputProvider } from './input'
import type { GameState, InputSample, Side } from './types'
import { clamp } from './constants'

export type InputClass = 'pointer' | 'motion_or_phone'
export class NetworkOpponentController implements InputProvider {
  private latest: InputSample = { x: 0, y: 0, vx: 0, vy: 0, pressed: false }
  private age = Infinity
  sequence = -1
  constructor(readonly inputClass: InputClass) {}
  submit(sequence: number, hand: InputSample) {
    if (sequence <= this.sequence) return false
    this.sequence = sequence
    this.age = 0
    this.latest = hand
    return true
  }
  restart() {
    this.sequence = -1; this.age = Infinity
    this.latest = { x: 0, y: 0, vx: 0, vy: 0, pressed: false }
  }
  read(dt: number) {
    this.age += dt
    if (this.age > 0.15) {
      this.latest.vx = this.latest.vy = 0
      this.latest.pressed = false
      this.latest.swing = undefined
    }
    return this.latest
  }
}
export interface NetworkDriver {
  advance(state: GameState, dt: number): void
  serve(): void
}
export type NetworkSeats = Record<Side, NetworkOpponentController>

export function networkTarget(s: GameState, side: Side, sample: InputSample, inputClass: InputClass, target: { x: number; y: number }) {
  const dir = side === 'player' ? 1 : -1
  const p = s.ball.position, v = s.ball.velocity
  target.x = clamp(sample.x * dir, -1.08, 1.08)
  target.y = clamp(sample.y + 1.025, 0.795, 1.46)
  if (s.phase === 'live' && s.hitter !== side) {
    const approach = clamp((p.z * dir - 0.14) / 1.19, 0, 1)
    const reach = clamp(1.45 - Math.abs(target.x - p.x) / 0.24, 0, 1)
    if (inputClass === 'pointer') target.x += (p.x - target.x) * approach * reach * 0.63
    target.y += (p.y + v.y * 0.012 - target.y) * approach * (inputClass === 'pointer' ? 0.88 : 0.55)
  }
}
