import { HALF_L, HALF_W, clamp } from './constants'
import type { ShotMark } from './coach'
import { intervals, type Interval } from './workout'

export type GhostMark = [xMillimeters: number, zMillimeters: number, speed: number, delayMs: number]
export interface Ghost {
  v: 1
  mode: 'Rally' | 'HIIT'
  rally: number
  strokes: number
  interval: Interval
  rounds: number
  marks: GhostMark[]
}
function integer(n: unknown, min: number, max: number): n is number {
  return typeof n === 'number' && Number.isSafeInteger(n) && n >= min && n <= max
}
export function validGhost(input: unknown): input is Ghost {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return false
  const g = input as Record<string, unknown>
  return Object.keys(g).length === 7 && g.v === 1 && (g.mode === 'Rally' || g.mode === 'HIIT') &&
    integer(g.rally, 0, 100000) && integer(g.strokes, 0, 5000) && integer(g.rounds, 3, 8) && intervals.some(i => i === g.interval) &&
    (g.mode === 'Rally' ? g.rally > 0 : g.strokes > 0) && Array.isArray(g.marks) && g.marks.length > 0 && g.marks.length <= 32 &&
    g.marks.every((m: unknown) => Array.isArray(m) && m.length === 4 && integer(m[0], -763, 763) &&
      integer(m[1], 0, 1370) && integer(m[2], 1, 110) && integer(m[3], 150, 5000))
}
export function encodeGhost(g: Ghost) {
  if (!validGhost(g)) throw new Error('Invalid ghost data')
  return btoa(JSON.stringify(g)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')
}
export function decodeGhost(input: string): Ghost | undefined {
  if (typeof input !== 'string' || input.length > 2048 || !/^[A-Za-z0-9_-]+$/.test(input)) return
  try {
    const g: unknown = JSON.parse(atob(input.replaceAll('-', '+').replaceAll('_', '/')))
    if (validGhost(g) && encodeGhost(g) === input) return g
  } catch { /* Invalid or truncated clipboard payload. */ }
}
export function makeGhost(shots: ShotMark[], rally: number, hiit?: { strokes: number; interval: Interval; rounds: number }): Ghost | undefined {
  if (!shots.length || !rally && !hiit?.strokes) return
  const counts = new Map<number, number>()
  const legal = shots.filter(s => s.side === 'player' && s.mark !== 'error')
  for (const shot of legal) counts.set(shot.point, (counts.get(shot.point) ?? 0) + 1)
  const best = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]
  if (!best) return
  const samples = legal.filter(s => hiit || s.point === best[0]).slice(-32)
  const marks = samples.map((s, i): GhostMark => [
    Math.round(clamp(-s.x, -HALF_W, HALF_W) * 1000) || 0, Math.round(clamp(Math.abs(s.z), 0, HALF_L) * 1000),
    Math.round(clamp(s.speed, 1, 110)), i ? Math.round(clamp(1000 * (s.time - samples[i - 1].time), 150, 5000)) : 1100,
  ])
  const ghost: Ghost = { v: 1, mode: hiit ? 'HIIT' : 'Rally', rally, marks, strokes: hiit?.strokes ?? 0,
    interval: hiit?.interval ?? '30/15', rounds: hiit?.rounds ?? 3 }
  if (validGhost(ghost)) return ghost
}
export const ghostScore = (g: Ghost) => g.mode === 'HIIT' ? g.strokes : g.rally
export const ghostLabel = (g: Ghost) => g.mode + ' · ' + ghostScore(g) + (g.mode === 'HIIT' ? ' strokes' : ' returns')
export function ghostIndex(ghost: Ghost, seconds: number) {
  let period = 0
  for (const point of ghost.marks) period += point[3]
  let t = seconds * 1000 % period
  for (let i = 0; i < ghost.marks.length; i++) {
    t -= ghost.marks[i][3]
    if (t < 0) return i
  }
  return 0
}
