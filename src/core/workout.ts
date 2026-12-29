import { clamp } from './constants'
import type { Hand, Shot, Swing } from './types'

export const workouts = ['Cardio Rally', 'HIIT Drills', 'Ball Machine'] as const
export type Workout = typeof workouts[number]
export const drills = ['Forehand Groove', 'Backhand Wall', 'Wide Footwork Shuffle', 'Topspin vs Slice Mix', 'Random Chaos'] as const
export type Drill = typeof drills[number]
export const intervals = ['30/15', '45/15', '60/20'] as const
export type Interval = typeof intervals[number]
export interface Target { x: number; depth: number }
export interface WorkoutPlan {
  mode: Workout
  drill: Drill
  interval: Interval
  rounds: number
  hand: Hand
  target?: Target
}
export const defaultPlan: WorkoutPlan = { mode: 'Cardio Rally', drill: 'Forehand Groove', interval: '30/15', rounds: 4, hand: 'Right' }
export interface WorkoutStats {
  strokes: number
  forehands: number
  backhands: number
  peak: number
  distance: number
  active: number
  longest: number
}

export class WorkoutSession {
  readonly stats: WorkoutStats = { strokes: 0, forehands: 0, backhands: 0, peak: 0, distance: 0, active: 0, longest: 0 }
  private previousX?: number
  private index = 0
  readonly work: number
  readonly rest: number
  readonly rounds: number
  phase: 'work' | 'rest' | 'complete' = 'work'
  round = 1
  remaining: number

  constructor(readonly plan: WorkoutPlan, private random = Math.random) {
    const [work, rest] = plan.interval.split('/').map(Number)
    this.work = work
    this.rest = rest
    this.rounds = clamp(Math.round(plan.rounds), 3, 8)
    this.remaining = work
  }
  get timed() { return this.plan.mode === 'HIIT Drills' }
  get duration() { return this.phase === 'rest' ? this.rest : this.work }
  advance(dt: number) {
    if (this.phase === 'complete' || !Number.isFinite(dt) || dt <= 0) return
    if (!this.timed) { this.stats.active += dt; return }
    let changed = false
    while (dt > 1e-8 && this.phase !== 'complete') {
      const elapsed = Math.min(dt, this.remaining)
      if (this.phase === 'work') this.stats.active += elapsed
      dt -= elapsed; this.remaining -= elapsed
      if (this.remaining > 1e-8) break
      changed = true; this.previousX = undefined
      if (this.phase === 'rest') { this.round++; this.phase = 'work'; this.remaining = this.work }
      else if (this.round >= this.rounds) { this.phase = 'complete'; this.remaining = 0 }
      else { this.phase = 'rest'; this.remaining = this.rest }
    }
    return changed ? this.phase : undefined
  }
  footwork(x?: number) {
    if (x === undefined || this.phase !== 'work') { this.previousX = undefined; return }
    if (this.previousX === undefined) this.previousX = x
    const distance = Math.abs(x - this.previousX)
    if (distance < 0.035) return
    if (distance < 0.35) this.stats.distance += distance
    this.previousX = x
  }
  contact(swing: Swing | undefined, rally: number, x: number) {
    const s = this.stats
    s.strokes++
    const forehand = swing ? swing.stroke === 'Forehand' : (x >= 0) === (this.plan.hand === 'Right')
    if (forehand) s.forehands++
    else s.backhands++
    s.peak = Math.max(s.peak, (swing?.speed ?? 0) * 3.6)
    s.longest = Math.max(s.longest, rally)
  }
  feed(): Shot {
    const n = this.index++, alternating = n % 2 === 0 ? 1 : -1
    const side = this.plan.hand === 'Right' ? 1 : -1
    const shot = { x: 0.38 * side, depth: 0.89, spinX: 60, spinY: 0, pace: 4.45 }
    if (this.timed) {
      shot.x = 0.57 * alternating
      shot.depth = n % 4 === 1 ? 1.21 : n % 4 === 3 ? 0.68 : 0.95
      shot.pace = 4.55 + this.round * 0.17 + (n % 4 === 1 ? 0.9 : 0)
    } else if (this.plan.mode === 'Cardio Rally') {
      shot.x = alternating * (0.2 + Math.min(0.34, n * 0.012))
      shot.pace = 4.05 + Math.min(2.6, this.stats.active / 70 + n * 0.024)
    } else if (this.plan.target) {
      shot.x = clamp(this.plan.target.x, -0.62, 0.62)
      shot.depth = clamp(this.plan.target.depth, 0.42, 1.22)
    } else switch (this.plan.drill) {
      case 'Forehand Groove': shot.x += side * this.random() * 0.11; break
      case 'Backhand Wall': shot.x = -side * (0.28 + this.random() * 0.09); shot.pace = 5.2; break
      case 'Wide Footwork Shuffle': shot.x = alternating * 0.6; break
      case 'Topspin vs Slice Mix': shot.spinX = alternating * 145; shot.x = 0.28 * alternating; break
      case 'Random Chaos':
        shot.x = (this.random() - 0.5) * 1.14
        shot.depth = 0.65 + this.random() * 0.52
        shot.pace = 4 + this.random() * 2.2
        shot.spinX = (this.random() - 0.5) * 320
        shot.spinY = (this.random() - 0.5) * 130
    }
    return shot
  }
}
