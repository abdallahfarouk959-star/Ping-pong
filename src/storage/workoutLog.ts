import type { WorkoutStats, Workout } from '../core/workout'
import { workouts } from '../core/workout'

export type WorkoutEntry = WorkoutStats & { at: number; mode: Workout }
const key = 'velox-workouts-v2'
const metrics = ['strokes', 'forehands', 'backhands', 'peak', 'distance', 'active', 'longest', 'at'] as const
export function workoutLog(): WorkoutEntry[] {
  try {
    const rows: unknown = JSON.parse(localStorage.getItem(key) ?? '[]')
    if (Array.isArray(rows)) return rows.filter((r: WorkoutEntry) => r && workouts.includes(r.mode) &&
      metrics.every(k => Number.isFinite(r[k]) && r[k] >= 0)).slice(0, 120)
  } catch { /* Storage may be unavailable. */ }
  return []
}
export function saveWorkout(entry: WorkoutEntry) {
  const rows = [entry, ...workoutLog()].slice(0, 120)
  try { localStorage.setItem(key, JSON.stringify(rows)) } catch { /* Keep the current summary available. */ }
  return rows
}
export function activity(rows: WorkoutEntry[], now = new Date()) {
  return Array.from({ length: 7 }, (_, i) => {
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6 + i)
    const end = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1)
    const seconds = rows.reduce((n, r) => n + (r.at >= day.getTime() && r.at < end.getTime() ? r.active : 0), 0)
    return { day: day.toLocaleDateString(undefined, { weekday: 'short' }), seconds }
  })
}
