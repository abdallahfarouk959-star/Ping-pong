import type { InputClass } from '../core/network'
import type { Bounce, GameState, InputSample, Phase, Side, SoundEvent, Swing } from '../core/types'
import { opposite, sign } from '../core/rules'
import { bound, controllerPacket, decode, obj, seq, shape, validCode, type ControllerWire, type PairRequest, type PairUpdate } from './controllerProtocol'

export type PlayerRequest =
  | { type: 'create'; input: InputClass }
  | { type: 'join'; code: string; input: InputClass }
  | { type: 'quick'; input: InputClass; open: boolean }
  | { type: 'reconnect'; code: string; token: string }
  | { type: 'ready' } | { type: 'rematch' } | { type: 'serve' } | { type: 'leave' }
  | { type: 'ping'; time: number }
  | { type: 'input'; n: number; hand: InputSample }
export type Request = PlayerRequest | PairRequest | ControllerWire
export interface RoomInfo {
  type: 'room'
  code: string
  token: string
  side: Side
  ready: boolean
  opponentReady: boolean
  joined: boolean
  ranked: boolean
  stage: 'lobby' | 'live' | 'grace' | 'finished'
  grace: number
}
export type BallWire = [number, number, number, number, number, number, number, number, number]
export type PaddleWire = [number, number, number, number]
export interface Snapshot {
  type: 'snapshot'
  n: number
  phase: Phase
  pending: Bounce
  server: Side
  hitter: Side
  point: Side | null
  reason: string
  score: [number, number]
  speed: number
  rally: number
  time: number
  elapsed: number
  ball: BallWire
  player: PaddleWire
  ai: PaddleWire
  events: SoundEvent[]
}
export type Response = RoomInfo | Snapshot | { type: 'queued' | 'left' } | { type: 'error'; message: string } |
  { type: 'pong'; time: number } | PairUpdate | ControllerWire
const input = (v: unknown) => v === 'pointer' || v === 'motion_or_phone'
const side = (v: unknown) => v === 'player' || v === 'ai'
const token = (v: unknown) => typeof v === 'string' && /^[a-f0-9]{32}$/.test(v)
function gesture(g: unknown): g is Swing {
  return obj(g) && shape(g, 'id stroke spin speed vx vy') && bound(g.id, 2147483647) && Number.isInteger(g.id) &&
    (g.stroke === 'Forehand' || g.stroke === 'Backhand') && ['Topspin','Slice','Sidespin','Flat'].some(s => g.spin === s) &&
    bound(g.speed, 13, 0) && bound(g.vx, 6) && bound(g.vy, 6)
}
export function validHand(h: unknown): h is InputSample {
  return obj(h) && shape(h, 'x y vx vy pressed' + (h.swing === undefined ? '' : ' swing')) &&
    bound(h.x, 1.1) && bound(h.y, 0.45, -0.24) && bound(h.vx, 6) && bound(h.vy, 6) && typeof h.pressed === 'boolean' &&
    (h.swing === undefined || gesture(h.swing))
}
export function parseRequest(text: string): Request | undefined {
  const v = decode(text)
  if (!obj(v)) return
  if (controllerPacket(v)) return v
  let ok = false
  switch (v.type) {
    case 'create': ok = shape(v, 'type input') && input(v.input); break
    case 'join': ok = shape(v, 'type code input') && validCode(v.code, 4) && input(v.input); break
    case 'quick': ok = shape(v, 'type input open') && input(v.input) && typeof v.open === 'boolean'; break
    case 'reconnect': ok = shape(v, 'type code token') && validCode(v.code, 4) && token(v.token); break
    case 'ready': case 'rematch': case 'serve': case 'leave': ok = shape(v, 'type'); break
    case 'ping': ok = shape(v, 'type time') && bound(v.time, 1e12, 0); break
    case 'input': ok = shape(v, 'type n hand') && seq(v.n) && validHand(v.hand); break
    case 'pair': ok = shape(v, 'type code role') && validCode(v.code) && (v.role === 'host' || v.role === 'phone'); break
  }
  if (ok) return v as Request
}
function tuple(v: unknown, limits: number[]) {
  return Array.isArray(v) && v.length === limits.length && v.every((n, i) => bound(n, limits[i]))
}
function sound(e: unknown) {
  return obj(e) && shape(e, 'kind x z speed spin brush matchPoint') && ['paddle','net','table','point','serve'].some(k => e.kind === k) &&
    bound(e.x, 4) && bound(e.z, 5) && bound(e.speed, 50, 0) && bound(e.spin, 1000, 0) && bound(e.brush, 600) && typeof e.matchPoint === 'boolean'
}
function snapshot(v: Record<string, unknown>) {
  return shape(v, 'type n phase pending server hitter point reason score speed rally time elapsed ball player ai events') &&
    seq(v.n) && ['ready','toss','live','freeze','gameover'].some(p => p === v.phase) &&
    ['server','cross','receive','return'].some(p => p === v.pending) && side(v.server) && side(v.hitter) && (v.point === null || side(v.point)) &&
    typeof v.reason === 'string' && v.reason.length <= 48 && Array.isArray(v.score) && v.score.length === 2 && v.score.every(seq) &&
    seq(v.speed) && v.speed <= 180 && seq(v.rally) && bound(v.time, 1e8, 0) && bound(v.elapsed, 1e8, 0) &&
    tuple(v.ball, [10,10,10,50,50,50,600,600,600]) && tuple(v.player, [1.1,2,0.5,1]) && tuple(v.ai, [1.1,2,0.5,1]) &&
    Array.isArray(v.events) && v.events.length <= 12 && v.events.every(sound)
}
export function parseResponse(text: string): Response | undefined {
  const v = decode(text)
  if (!obj(v)) return
  if (controllerPacket(v)) return v
  let ok = false
  switch (v.type) {
    case 'room':
      ok = shape(v, 'type code token side ready opponentReady joined ranked stage grace') && token(v.token) && validCode(v.code, 4) && side(v.side) &&
        [v.ready, v.opponentReady, v.joined, v.ranked].every(b => typeof b === 'boolean') &&
        ['lobby','live','grace','finished'].some(k => v.stage === k) && bound(v.grace, 15000, 0)
      break
    case 'snapshot': ok = snapshot(v); break
    case 'error': ok = shape(v, 'type message') && typeof v.message === 'string' && v.message.length <= 180; break
    case 'queued': case 'left': ok = shape(v, 'type'); break
    case 'paired': ok = shape(v, 'type connected') && typeof v.connected === 'boolean'; break
    case 'pong': ok = shape(v, 'type time') && bound(v.time, 1e12, 0); break
  }
  if (ok) return v as Response
}
export function toSnapshot(s: GameState, n: number, seat: Side, events: SoundEvent[]): Snapshot {
  const dir = sign(seat), other = opposite(seat)
  const player = s[seat], ai = s[other]
  const { position: b, velocity: v, spin: w } = s.ball
  const rel = (value: Side) => seat === value ? 'player' : 'ai'
  return {
    type: 'snapshot', n, phase: s.phase, pending: s.pending, server: rel(s.server), hitter: rel(s.hitter),
    point: s.point ? rel(s.point) : null, reason: s.reason, score: [s.score[seat], s.score[other]],
    speed: s.speed, rally: s.rally, time: s.time, elapsed: s.elapsed,
    ball: [dir * b.x, b.y, dir * b.z, dir * v.x, v.y, dir * v.z, dir * w.x, w.y, dir * w.z],
    player: [dir * player.position.x, player.position.y, dir * player.tilt, player.stroke],
    ai: [dir * ai.position.x, ai.position.y, dir * ai.tilt, ai.stroke],
    events: events.map(e => ({ ...e, x: dir * e.x, z: dir * e.z })),
  }
}
