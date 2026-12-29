export type Side = 'player' | 'ai'
export type Difficulty = 'Chill' | 'Club' | 'Pro' | 'Nemesis'
export const playstyles = ['All-Rounder', 'Looper', 'Chopper', 'Blocker'] as const
export type Playstyle = typeof playstyles[number]
export const arenas = ['Dark Studio', 'Training Hall', 'Night Rooftop'] as const
export type Arena = typeof arenas[number]
export const themes = ['slate', 'navy', 'emerald'] as const
export type Theme = typeof themes[number]
export const colors = ['crimson', 'carbon', 'jade', 'ivory'] as const
export type Colorway = typeof colors[number]
export type Hand = 'Right' | 'Left'
export type Stroke = 'Forehand' | 'Backhand'
export type Spin = 'Topspin' | 'Slice' | 'Sidespin' | 'Flat'
export interface Swing {
  id: number
  stroke: Stroke
  spin: Spin
  speed: number
  vx: number
  vy: number
}
export type InputMode = 'pointer' | 'motion' | 'phone'
export type Phase = 'ready' | 'toss' | 'live' | 'freeze' | 'gameover'
export type Bounce = 'server' | 'cross' | 'receive' | 'return'
export type Vec = { x: number; y: number; z: number }
export interface BallState {
  position: Vec
  velocity: Vec
  spin: Vec
}
export interface PaddleState {
  position: Vec
  previous: Vec
  velocity: Vec
  tilt: number
  stroke: number
}
export interface MatchConfig {
  mode: 'match' | 'rally'
  difficulty: Difficulty
  length: 7 | 11
  color: Colorway
  style?: Playstyle
  input?: InputMode
  pace?: number
}
export interface MatchStats {
  longest: number
  fastest: number
  winners: number
}
export interface GameState {
  config: MatchConfig
  demo: boolean
  phase: Phase
  paused: boolean
  ball: BallState
  player: PaddleState
  ai: PaddleState
  server: Side
  hitter: Side
  pending: Bounce
  serving: boolean
  score: Record<Side, number>
  rally: number
  speed: number
  stats: MatchStats
  point: Side | null
  reason: string
  time: number
  elapsed: number
  slow: number
}
export interface DifficultyProfile {
  delay: number
  speed: number
  horizon: number
  spread: number
  spin: number
  error: number
  pace: number
}
export interface InputSample {
  x: number
  y: number
  vx: number
  vy: number
  pressed: boolean
  swing?: Swing
}
export interface Shot {
  x: number
  depth: number
  pace: number
  spinX: number
  spinY: number
}
export type SoundEvent = {
  kind: 'paddle' | 'table' | 'net' | 'serve' | 'point' | 'work' | 'rest'
  speed: number
  spin: number
  brush?: number
  matchPoint?: boolean
  x: number
  z: number
}
export type GameEvent = SoundEvent | { kind: 'change' | 'finish' }
