import { BASELINE, clamp } from '../core/constants'
import type { Hand, GameState } from '../core/types'
import type { Landmark, PoseFrame } from '../core/poseInput'

export const mockHome = { x: 0.5, y: 0.31, width: 0.17 }
export interface MockPose {
  x?: number
  y?: number
  reach?: number
  lift?: number
  hand?: Hand
  width?: number
  jitter?: number
  missing?: boolean
}
export function mockPose(time: number, opts: MockPose = {}): PoseFrame {
  if (opts.missing) return { time, points: [] }
  const width = opts.width ?? mockHome.width
  const k = width / 0.42
  const jitter = opts.jitter ?? 0.0012
  const cx = 0.5 + (opts.x ?? 0) * k
  const cy = mockHome.y - (opts.y ?? 0) * k / 0.75
  const hand = opts.hand === 'Left' ? -1 : 1
  const points: Landmark[] = []
  function set(i: number, x: number, y: number) {
    points[i] = { x: cx + x * k + jitter * Math.sin(time * 57 + i), y: cy + y * k / 0.75 + jitter * Math.cos(time * 53 - i), z: 0, visibility: 0.98 }
  }
  set(0, 0, -0.23)
  for (let j = 0; j < 2; j++) {
    const side = j === 1 ? 1 : -1
    const reach = side === hand ? opts.reach ?? side * 0.2 : side * 0.27
    const lift = side === hand ? opts.lift ?? 0 : -0.08
    set(11 + j, side * 0.21, 0)
    set(13 + j, side * 0.15 + 0.4 * reach, 0.24 - lift * 0.33)
    set(15 + j, reach, 0.225 - lift)
    set(23 + j, side * 0.146, 0.5)
  }
  return { points, time }
}

export function* mockPoseStream(seconds: number, pose: (time: number) => MockPose) {
  for (let i = 0; i < Math.round(seconds * 30); i++) yield mockPose(i / 30, pose(i / 30))
}

export class DemoPilot {
  private x = 0
  private reach = 0.12
  private lift = -0.09
  private previous = 0
  private swingAt = -10
  private direction = 1
  frame(time: number, s: GameState, hand: Hand) {
    const { position: p, velocity: v } = s.ball
    const dt = clamp(time - this.previous, 0, 0.06)
    this.previous = time
    const incoming = s.phase === 'live' && v.z > 0 && s.hitter === 'ai'
    const until = incoming ? (BASELINE - 0.02 - p.z) / v.z / (s.config.pace ?? 0.72) : Infinity
    const target = incoming ? clamp(p.x + v.x * (BASELINE - p.z) / v.z, -0.93, 0.93) : 0
    const reach = clamp(target * 0.72, -0.3, 0.3)
    this.x += clamp(target - reach * 0.83 - this.x, -dt * 1.95, dt * 1.95)
    this.reach += clamp(reach - this.reach, -dt * 0.74, dt * 0.74)
    if (until <= 0.112 && until >= -0.02 && time - this.swingAt > 0.45) {
      this.swingAt = time
      this.direction = s.rally % 3 === 1 ? -1 : 1
    }
    const age = time - this.swingAt
    const lift = age < 0.25 ? (-0.125 + clamp(age * 2.68, 0, 0.29)) * this.direction : -0.08
    this.lift += clamp(lift - this.lift, -dt * (age < 0.25 ? 3.6 : 0.54), dt * (age < 0.25 ? 3.6 : 0.54))
    return mockPose(time, { hand, x: this.x, reach: this.reach, lift: this.lift })
  }
}
