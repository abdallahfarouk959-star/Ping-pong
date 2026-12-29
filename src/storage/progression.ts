import type { GameState } from '../core/types'
import type { WorkoutSession } from '../core/workout'

export const achievements = {
  first: 'First win', rally: '20 returns', smash: '40 km/h drive', nemesis: 'Beat Nemesis',
  hiit: 'Interval finisher', distance: '100 m footwork', daily: 'Daily complete',
}
export type Badge = keyof typeof achievements
export interface Progression { earned: Badge[]; done: string[] }
const key = 'velox-progress-v2'
export function localDay(now = new Date()) {
  return [now.getFullYear(), String(now.getMonth() + 1).padStart(2, '0'), String(now.getDate()).padStart(2, '0')].join('-')
}
export const challenges = [
  { id: 'rally', title: 'Keep a rally going for 12 returns', action: 'Start Rally' },
  { id: 'hiit', title: 'Finish three HIIT rounds', action: 'Set up HIIT' },
  { id: 'club', title: 'Beat a Club Chopper', action: 'Play Chopper' },
] as const
export function dailyDrill(day = localDay()) {
  let seed = 7
  for (const char of day) seed = (seed * 31 + char.charCodeAt(0)) >>> 0
  return challenges[seed % challenges.length]
}
export function readProgress(): Progression {
  try {
    const p: Progression = JSON.parse(localStorage.getItem(key) ?? 'null')
    if (Array.isArray(p?.earned) && Array.isArray(p.done)) return {
      earned: p.earned.filter(k => Object.hasOwn(achievements, k)),
      done: p.done.filter(d => typeof d === 'string' && /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(d)).slice(-60),
    }
  } catch { /* Local storage is optional. */ }
  return { earned: [], done: [] }
}
export function progressAfter(before: Progression, state: GameState, workout?: WorkoutSession, day = localDay()) {
  const earned = new Set(before.earned), done = new Set(before.done)
  const won = state.config.mode === 'match' && state.score.player >= state.config.length && state.score.player - state.score.ai >= 2
  const intervals = !!workout?.timed && workout.phase === 'complete' && workout.round >= 3
  if (won) earned.add('first')
  if (won && state.config.difficulty === 'Nemesis') earned.add('nemesis')
  if (state.stats.longest >= 20) earned.add('rally')
  if (state.stats.fastest >= 40) earned.add('smash')
  if (intervals) earned.add('hiit')
  if (workout && workout.stats.distance >= 100) earned.add('distance')
  const completed = { rally: state.stats.longest >= 12, hiit: intervals,
    club: won && state.config.difficulty === 'Club' && state.config.style === 'Chopper' }
  if (completed[dailyDrill(day).id]) { earned.add('daily'); done.add(day) }
  return { earned: [...earned], done: [...done].slice(-60) }
}
export function saveProgress(value: Progression) {
  try { localStorage.setItem(key, JSON.stringify(value)) } catch { /* Play without persistence. */ }
}
