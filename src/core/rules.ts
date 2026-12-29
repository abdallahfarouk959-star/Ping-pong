import type { GameState, Side } from './types'

export const opposite = (side: Side): Side => side === 'player' ? 'ai' : 'player'
export const half = (z: number): Side => z > 0 ? 'player' : 'ai'
export const sign = (side: Side) => side === 'player' ? 1 : -1
export const matchWon = (s: GameState) => s.config.mode === 'match' &&
  Math.max(s.score.player, s.score.ai) >= s.config.length && Math.abs(s.score.player - s.score.ai) >= 2

export function serverAt(a: number, b: number, length: number): Side {
  const deuce = 2 * (length - 1)
  const turns = Math.floor(Math.min(deuce, a + b) / 2) + Math.max(0, a + b - deuce)
  return turns % 2 === 0 ? 'player' : 'ai'
}

export function fault(s: GameState, loser: Side, reason: string) {
  if (s.phase !== 'live') return
  s.phase = 'freeze'
  s.elapsed = 0
  s.reason = reason
  s.point = opposite(loser)
  if (s.demo || s.config.mode === 'rally') return
  s.score[s.point]++
  if (s.point === s.hitter && s.pending === 'return') s.stats.winners += Number(s.point === 'player')
  if (matchWon(s) || (s.speed > 32 && s.point === s.hitter && s.pending === 'return')) s.slow = 0.55
}

export function bounce(s: GameState) {
  const side = half(s.ball.position.z)
  if (s.pending === 'server' && side === s.hitter) s.pending = 'cross'
  else if (s.pending === 'receive' && side !== s.hitter) s.pending = 'return'
  else if (s.pending === 'return') fault(s, opposite(s.hitter), 'Double bounce')
  else fault(s, s.hitter, s.serving ? 'Service fault' : 'Wrong side')
}

export function crossed(s: GameState) {
  if (s.pending === 'cross') s.pending = 'receive'
  else fault(s, s.pending === 'return' ? opposite(s.hitter) : s.hitter, 'Service fault')
}

export function out(s: GameState) {
  const returned = s.pending === 'return'
  fault(s, returned ? opposite(s.hitter) : s.hitter, returned ? 'Missed return' : 'Out')
}
