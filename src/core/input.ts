import { clamp } from './constants'
import type { InputSample } from './types'

export interface InputProvider {
  guide?(x: number, incoming: boolean, dt: number): void
  readonly forgiveness?: number
  readonly body?: { x: number; y: number }
  read(dt: number): Readonly<InputSample>
}

export class PointerInputProvider implements InputProvider {
  private sample: InputSample = { x: 0, y: 0, vx: 0, vy: 0, pressed: false }
  private last = -1
  private age = 0

  move(x: number, y: number, timestamp: number) {
    const s = this.sample
    const interval = (timestamp - this.last) / 1000
    const dt = clamp(interval, 0.003, 0.08)
    const k = 1 - Math.exp(-dt * 28)
    if (interval > 0.14 || this.last < 0) {
      s.vx = s.vy = 0
    } else {
      s.vx += (clamp((x - s.x) / dt, -6, 6) - s.vx) * k
      s.vy += (clamp((y - s.y) / dt, -6, 6) - s.vy) * k
    }
    s.x = x
    s.y = y
    this.last = timestamp
    this.age = 0
  }

  press(value: boolean) { this.sample.pressed = value }

  reset() {
    this.last = -1
    this.sample.vx = this.sample.vy = 0
    this.press(false)
  }

  read(dt: number) {
    this.age += dt
    if (this.age > 0.024) {
      this.sample.vx *= Math.exp(-dt * 17)
      this.sample.vy *= Math.exp(-dt * 17)
    }
    return this.sample
  }
}

export const touchOffset = (height: number) => Math.min(92, height * 0.13)
