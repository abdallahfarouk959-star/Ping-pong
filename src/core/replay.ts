import { clamp } from './constants'
import type { GameState, PaddleState, Vec } from './types'

const stride = 20
export const replayRate = 40
export const replaySpeeds = [0.4, 0.7, 1] as const
export type ReplaySpeed = typeof replaySpeeds[number]
export interface ReplayClip { frames: Float32Array; rally: number; duration: number }

function pack(data: Float32Array, offset: number, p: Vec) {
  data[offset] = p.x; data[offset + 1] = p.y; data[offset + 2] = p.z
}
function paddle(data: Float32Array, offset: number, p: PaddleState) {
  pack(data, offset, p.position)
  data[offset + 3] = p.tilt; data[offset + 4] = p.stroke
}
export class ReplayRecorder {
  private readonly data: Float32Array
  private cursor = 0
  private count = 0
  private lastTime = -Infinity
  last?: ReplayClip
  longest?: ReplayClip
  constructor(readonly cap = 40 * replayRate) {
    this.data = new Float32Array(cap * stride)
  }
  get length() { return this.count }
  get bytes() { return this.data.byteLength + (this.last?.frames.byteLength ?? 0) + (this.longest?.frames.byteLength ?? 0) }
  reset() { this.last = this.longest = undefined; this.clearPoint() }
  clearPoint() { this.count = this.cursor = 0; this.lastTime = -Infinity }
  capture(s: GameState, force = false) {
    if (!force && (s.phase !== 'live' && s.phase !== 'toss' || s.time - this.lastTime < 1 / replayRate - 1e-7)) return
    this.lastTime = s.time
    const i = this.cursor * stride, data = this.data
    data[i] = s.time
    pack(data, i + 1, s.ball.position)
    pack(data, i + 4, s.ball.velocity)
    pack(data, i + 7, s.ball.spin)
    paddle(data, i + 10, s.player)
    paddle(data, i + 15, s.ai)
    this.cursor = (this.cursor + 1) % this.cap
    this.count = Math.min(this.count + 1, this.cap)
  }
  seal(s: GameState) {
    if (this.count === 0) return
    this.capture(s, true)
    const frames = new Float32Array(this.count * stride)
    const start = this.count === this.cap ? this.cursor * stride : 0
    const size = Math.min(frames.length, this.data.length - start)
    frames.set(this.data.subarray(start, start + size))
    if (size < frames.length) frames.set(this.data.subarray(0, frames.length - size), size)
    const duration = frames[frames.length - stride] - frames[0]
    this.last = { frames, rally: s.rally, duration }
    if (!this.longest || s.rally > this.longest.rally) this.longest = this.last
    this.clearPoint()
  }
}

export class ReplayPlayer {
  readonly state: GameState
  playing = true
  speed: ReplaySpeed = 0.7
  time = 0
  private index = 0
  constructor(readonly clip: ReplayClip, source: GameState) {
    this.state = structuredClone(source)
    this.state.demo = false; this.state.phase = 'live'; this.state.paused = false
    this.seek(0)
  }
  advance(delta: number) {
    if (!this.playing) return
    this.seek(this.time + delta * this.speed)
    if (this.time >= this.clip.duration) this.playing = false
  }
  seek(time: number) {
    const a = this.clip.frames, end = a.length - stride
    this.time = clamp(time, 0, this.clip.duration)
    const t = this.state.time = a[0] + this.time
    while (this.index > 0 && a[this.index] > t) this.index -= stride
    while (this.index < end && a[this.index + stride] <= t) this.index += stride
    const i = this.index, j = Math.min(i + stride, end)
    const ratio = i === j || a[i] === a[j] ? 0 : (t - a[i]) / (a[j] - a[i])
    const lerp = (k: number) => a[i + k] + (a[j + k] - a[i + k]) * ratio
    const read = (p: Vec, k: number) => { p.x = lerp(k); p.y = lerp(k + 1); p.z = lerp(k + 2) }
    const { ball, player, ai } = this.state
    read(ball.position, 1); read(ball.velocity, 4); read(ball.spin, 7)
    read(player.position, 10); player.tilt = lerp(13); player.stroke = lerp(14)
    read(ai.position, 15); ai.tilt = lerp(18); ai.stroke = lerp(19)
  }
}
