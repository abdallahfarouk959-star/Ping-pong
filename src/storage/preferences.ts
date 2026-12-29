import { cameras, eyeHeights, type CameraPreset, type EyeHeight } from '../scene/camera'
import { defaultConfig } from '../core/engine'
import { arenas, colors, playstyles, themes, type Arena, type Difficulty, type GameState, type MatchConfig, type Playstyle, type Theme } from '../core/types'
import { clamp } from '../core/constants'
import { graphicsModes, type GraphicsMode } from '../scene/quality'

export const difficulties: Difficulty[] = ['Chill', 'Club', 'Pro', 'Nemesis']
export interface Preferences extends MatchConfig {
  serverUrl: string
  sensitivity: number
  mouseCapture: boolean
  motionDebug: boolean
  forgiveness: number
  graphics: GraphicsMode
  stats: boolean
  camera: CameraPreset
  motionCamera: CameraPreset
  eyeHeight: EyeHeight
  pace: number
  ball: 'White' | 'Orange'
  theme: Theme
  arena: Arena
  style: Playstyle
  cursor: boolean
  sound: boolean
  volume: number
}
export type Records = { best: number; results: Record<Difficulty, [number, number]> }
export const defaults: Preferences = {
  mouseCapture: true,
  motionDebug: false, forgiveness: 0.65,
  graphics: 'Auto', stats: false,
  ...defaultConfig, serverUrl: '', style: 'All-Rounder', arena: 'Dark Studio', sensitivity: 1, camera: 'Classic', motionCamera: 'Table-Level (Real)', eyeHeight: 175, pace: 0.72, ball: 'White', theme: 'slate', cursor: true, sound: true, volume: 0.65,
}
export const emptyRecords = (): Records => ({ best: 0, results: { Chill: [0, 0], Club: [0, 0], Pro: [0, 0], Nemesis: [0, 0] } })

function load<T>(key: string, fallback: T): T {
  try { return JSON.parse(localStorage.getItem('studio-v1-' + key) || 'null') ?? fallback }
  catch { return fallback }
}
export function save(key: 'settings' | 'records', value: Preferences | Records) {
  try { localStorage.setItem('studio-v1-' + key, JSON.stringify(value)) }
  catch { /* Private sessions can still play with in-memory preferences. */ }
}
const choice = <T,>(v: T, options: T[]) => options.includes(v) ? v : options[0]
const finite = (n: number, low: number, high: number, fallback = 0) => Number.isFinite(n) ? clamp(n, low, high) : fallback
export function readSettings(): Preferences {
  const p = load('settings', defaults)
  return {
    mouseCapture: p.mouseCapture !== false,
    motionDebug: p.motionDebug === true, forgiveness: finite(p.forgiveness, 0, 1, 0.65),
    graphics: graphicsModes.includes(p.graphics) ? p.graphics : 'Auto', stats: p.stats === true,
    serverUrl: typeof p.serverUrl === 'string' ? p.serverUrl.slice(0, 512) : '',
    mode: choice(p.mode, ['match', 'rally']), length: p.length === 7 ? 7 : 11,
    color: choice(p.color, [...colors]), difficulty: difficulties.includes(p.difficulty) ? p.difficulty : 'Club',
    camera: String(p.camera) === 'Broadcast' ? 'Broadcast Side' : choice(p.camera, [...cameras]),
    motionCamera: cameras.includes(p.motionCamera) ? p.motionCamera : defaults.motionCamera,
    eyeHeight: eyeHeights.includes(p.eyeHeight) ? p.eyeHeight : defaults.eyeHeight,
    pace: finite(p.pace ?? defaults.pace, 0.6, 1, defaults.pace),
    theme: choice(p.theme, [...themes]), arena: choice(p.arena, [...arenas]), style: choice(p.style, [...playstyles]),
    ball: choice(p.ball, ['White', 'Orange']), cursor: p.cursor !== false, sound: p.sound !== false,
    volume: finite(p.volume, 0, 1, defaults.volume), sensitivity: finite(p.sensitivity, 0.55, 1.8, 1),
  }
}
export function readRecords(): Records {
  const saved = load('records', emptyRecords())
  const data = emptyRecords()
  data.best = finite(saved.best, 0, 1e9)
  for (const d of difficulties) {
    const pair = saved.results?.[d]
    if (Array.isArray(pair)) data.results[d] = [finite(pair[0], 0, 1e9), finite(pair[1], 0, 1e9)]
  }
  return data
}
export function record(data: Records, s: GameState, completed: boolean) {
  const next = { best: Math.max(data.best, s.stats.longest), results: { ...data.results } }
  if (completed && s.config.mode === 'match') {
    const key = s.config.difficulty
    const pair: [number, number] = [...data.results[key]]
    pair[s.score.player > s.score.ai ? 0 : 1]++
    next.results[key] = pair
  }
  return next
}
