import { clamp } from './constants'
import type { Vec } from './types'

function blend(cutoff: number, dt: number) {
  const r = 2 * Math.PI * cutoff * dt
  return r / (1 + r)
}

export class OneEuroFilter {
  private previous = 0
  private filtered = 0
  private derivative = 0
  private time = -Infinity

  constructor(private minCutoff = 1.1, private beta = 9, private derivativeCutoff = 1.4) {}

  reset() { this.time = -Infinity }
  filter(value: number, seconds: number) {
    if (!Number.isFinite(value) || !Number.isFinite(seconds) || seconds <= this.time) return this.filtered
    const dt = seconds - this.time
    this.time = seconds
    if (dt > 0.25) {
      this.previous = this.filtered = value
      this.derivative = 0
    } else {
      const velocity = (value - this.previous) / clamp(dt, 0.001, 0.25)
      this.previous = value
      this.derivative += blend(this.derivativeCutoff, dt) * (velocity - this.derivative)
      const cutoff = this.minCutoff + this.beta * Math.abs(this.derivative)
      this.filtered += blend(cutoff, dt) * (value - this.filtered)
    }
    return this.filtered
  }
}

export class LandmarkFilter {
  private x: OneEuroFilter
  private y: OneEuroFilter
  private z: OneEuroFilter
  readonly value: Vec = { x: 0, y: 0, z: 0 }
  constructor(cutoff = 1.1, beta = 9) {
    this.x = new OneEuroFilter(cutoff, beta)
    this.y = new OneEuroFilter(cutoff, beta)
    this.z = new OneEuroFilter(cutoff, beta * 0.42)
  }
  reset() { this.x.reset(); this.y.reset(); this.z.reset() }
  filter(point: { x: number; y: number; z?: number }, seconds: number) {
    this.value.x = this.x.filter(point.x, seconds)
    this.value.y = this.y.filter(point.y, seconds)
    this.value.z = this.z.filter(point.z ?? 0, seconds)
    return this.value
  }
}
