import type { Hand } from '../core/types'

export type SensorVector = [number, number, number]
export interface SensorPacket {
  type: 'sensor'
  n: number
  time: number
  acc: SensorVector
  gyro: SensorVector | null
  roll: number
  pitch: number
  hand: Hand
  sensitivity: number
  assist?: boolean
}
export type Role = 'host' | 'phone'
export type PairRequest = { type: 'pair'; role: Role; code: string }
export type ControllerSignal = { type: 'signal'; description: { type: 'offer' | 'answer'; sdp: string } } |
  { type: 'ice'; candidate: string; index: number; mid: string }
export type ControllerData = SensorPacket | { type: 'trigger' } | { type: 'impact' } |
  { type: 'echo' | 'ack'; time: number }
export type ControllerWire = ControllerData | ControllerSignal
export type PairUpdate = { type: 'paired'; connected: boolean }
export const codes = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
export function validCode(code: unknown, length = 6): code is string {
  return typeof code === 'string' && code.length === length && [...code].every(char => codes.includes(char))
}
export function pairingCode() {
  return Array.from(crypto.getRandomValues(new Uint8Array(6)), n => codes[n % codes.length]).join('')
}
export function obj(data: unknown): data is Record<string, unknown> {
  return data !== null && typeof data === 'object' && !Array.isArray(data)
}
export function bound(n: unknown, limit: number, min = -limit): n is number {
  return typeof n === 'number' && Number.isFinite(n) && n >= min && n <= limit
}
export function seq(n: unknown): n is number { return bound(n, 2147483647, 0) && Number.isInteger(n) }
export function shape(value: Record<string, unknown>, keys: string) {
  const fields = keys.split(' ')
  return Object.keys(value).length === fields.length && fields.every(field => Object.hasOwn(value, field))
}
export function decode(text: string): unknown {
  if (typeof text !== 'string' || text.length > 24000) return
  try { return JSON.parse(text) as unknown } catch { return }
}
function triple(a: unknown, limit: number) {
  return Array.isArray(a) && a.length === 3 && a.every(v => bound(v, limit))
}
export function sensorPacket(value: unknown): value is SensorPacket {
  return obj(value) && value.type === 'sensor' && (shape(value, 'type n time acc gyro roll pitch hand sensitivity') ||
    shape(value, 'type n time acc gyro roll pitch hand sensitivity assist') && typeof value.assist === 'boolean') &&
    seq(value.n) && bound(value.time, 1e12, 0) && triple(value.acc, 150) && (value.gyro === null || triple(value.gyro, 2600)) &&
    bound(value.roll, 180) && bound(value.pitch, 180) && (value.hand === 'Left' || value.hand === 'Right') && bound(value.sensitivity, 2, 0.5)
}
export function controllerPacket(value: unknown): value is ControllerWire {
  if (!obj(value)) return false
  switch (value.type) {
    case 'sensor': return sensorPacket(value)
    case 'impact': case 'trigger': return shape(value, 'type')
    case 'ack': case 'echo': return shape(value, 'type time') && bound(value.time, 1e12, 0)
    case 'signal': {
      const d = value.description
      return shape(value, 'type description') && obj(d) && shape(d, 'type sdp') && (d.type === 'offer' || d.type === 'answer') &&
        typeof d.sdp === 'string' && d.sdp.length > 0 && d.sdp.length <= 18000
    }
    case 'ice': return shape(value, 'type candidate index mid') && typeof value.candidate === 'string' && value.candidate.length <= 1800 &&
      seq(value.index) && value.index < 20 && typeof value.mid === 'string' && value.mid.length < 64
    default: return false
  }
}
export function fromRole(packet: ControllerWire, role: Role) {
  if (packet.type === 'sensor' || packet.type === 'trigger') return role === 'phone'
  if (packet.type === 'impact') return role === 'host'
  if (packet.type === 'signal') return packet.description.type === (role === 'host' ? 'offer' : 'answer')
  return true
}
