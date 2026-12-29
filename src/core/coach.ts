import { HALF_L, HALF_W, clamp } from './constants'
import type { GameState, Hand, Side } from './types'

export const depths = ['Short', 'Mid', 'Deep'] as const
export type Zone = { side: 'FH' | 'BH'; depth: typeof depths[number] }
export type Mark = 'landing' | 'winner' | 'miss' | 'error'
export interface ShotMark {
  x: number
  z: number
  side: Side
  time: number
  speed: number
  mark: Mark
  point: number
}
export const filters = ['All Shots', 'Winners', 'Lost Points'] as const
export type ShotFilter = typeof filters[number]
export function zone(x: number, z: number, hand: Hand = 'Right'): Zone {
  return { side: (x >= 0) === (hand === 'Right') ? 'FH' : 'BH', depth: depths[clamp(Math.floor(3 * Math.abs(z) / HALF_L), 0, 2)] }
}
export function targetFor(cell: Zone, hand: Hand) {
  const right = (cell.side === 'FH') === (hand === 'Right')
  return { x: (right ? 1 : -1) * HALF_W * 0.58, depth: { Short: 0.48, Mid: 0.8, Deep: 1.14 }[cell.depth] }
}
export function selected(shot: ShotMark, filter: ShotFilter) {
  if (filter === 'Winners') return shot.mark === 'winner' && shot.side === 'player'
  if (filter === 'Lost Points') return shot.mark === 'miss' || shot.mark === 'error'
  return true
}
export function analyze(shots: readonly ShotMark[], hand: Hand) {
  const scores = new Map<string, { cell: Zone; count: number }>()
  let lost = 0, errors = 0, wins = 0, deep = 0, played = 0
  for (const shot of shots) {
    const cell = zone(shot.x, shot.z, hand)
    if (selected(shot, 'Lost Points')) {
      lost++
      if (shot.mark === 'error') errors++
      const key = cell.side + cell.depth
      const entry = scores.get(key) ?? { cell, count: 0 }
      entry.count++
      scores.set(key, entry)
    }
    if (shot.side === 'player' && shot.mark !== 'error') {
      played++
      if (cell.depth === 'Deep') deep++
      if (shot.mark === 'winner') wins++
    }
  }
  const worst = [...scores.values()].sort((a, b) => b.count - a.count)[0]
  const insights: string[] = []
  const losses = lost === 1 ? 'loss' : 'losses'
  const landings = played === 1 ? 'legal landing' : 'legal landings'
  if (worst) insights.push(worst.count + ' of ' + lost + ' ' + losses + ' came in the ' + worst.cell.depth.toLowerCase() + ' ' +
    (worst.cell.side === 'FH' ? 'forehand' : 'backhand') + ' zone. Rehearse that placement first.')
  if (lost) insights.push('Own faults accounted for ' + errors + ' of ' + lost + ' ' + losses + '. ' + (errors * 2 >= lost ? 'Aim inside the lines with a shorter swing.' : 'Get your feet set before the bounce.'))
  if (played) {
    insights.push(deep + ' of ' + played + ' ' + landings + ' reached the deep third. ' + (deep * 2 >= played ? 'Mix in a shorter return.' : 'Try driving toward the end line.'))
    if (!lost) insights.push(wins + (wins === 1 ? ' outright winner from ' : ' outright winners from ') + played + ' ' + landings + '.')
  }
  return { insights, weakness: worst?.cell, lost, errors, wins, played }
}

export class ShotTracker {
  readonly shots: ShotMark[] = []
  private number = 0
  private pending?: ShotMark
  constructor(readonly hand: Hand = 'Right', private cap = 1500) {}
  bounce(s: GameState) {
    if (s.pending !== 'receive' || Math.sign(s.ball.position.z) !== (s.hitter === 'player' ? -1 : 1)) return
    this.pending = this.add(s, 'landing')
  }
  private add(s: GameState, mark: Mark) {
    const { x, z } = s.ball.position
    const shot = { x, z, time: s.time, side: s.hitter, mark, speed: s.speed, point: this.number }
    if (this.shots.length >= this.cap) this.shots.shift()
    this.shots.push(shot)
    return shot
  }
  point(s: GameState) {
    if (this.pending && s.pending === 'return' && s.hitter === this.pending.side && s.point === s.hitter) {
      this.pending.mark = s.point === 'player' ? 'winner' : 'miss'
    } else if (s.point === 'ai') {
      const marker = this.add(s, 'error')
      marker.side = 'player'
    }
    this.pending = undefined
    this.number++
  }
}
