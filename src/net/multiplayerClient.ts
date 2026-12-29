import { clamp } from '../core/constants'
import type { InputProvider } from '../core/input'
import type { InputClass, NetworkDriver } from '../core/network'
import type { GameState, InputMode, InputSample, PaddleState, SoundEvent } from '../core/types'
import { parseResponse, type PaddleWire, type PlayerRequest, type RoomInfo, type Snapshot } from './protocol'

const key = 'velox-elo'
function rating() {
  try {
    const n = Number(localStorage.getItem(key))
    if (Number.isInteger(n) && n >= 100 && n <= 3000) return n
  } catch { /* Optional local rating. */ }
  return 1200
}
export function elo(current: number, won: boolean) {
  const expected = 1 / (1 + 10 ** ((1200 - current) / 400))
  return clamp(Math.round(current + 28 * (Number(won) - expected)), 100, 3000)
}
interface Callbacks {
  notify: () => void
  start: () => void
  sound: (event: SoundEvent) => void
}
export type JoinAction = 'create' | 'join' | 'quick'
type Connection = 'Offline' | 'Connecting' | 'Queued' | 'Connected' | 'Reconnecting' | 'Ended'
const unavailable = 'Offline / No Server Connected'
export class MultiplayerClient implements NetworkDriver {
  private socket?: WebSocket
  private url = ''
  private timeout = 0
  private monitor = 0
  private retry = 0
  private expires = 0
  private updatedAt = 0
  private lastPong = 0
  private n = 0
  private frame?: Snapshot
  private lastSwing?: number
  private lastSent = 0
  private active = false
  private wasScored = false
  private provider: InputProvider
  room?: RoomInfo
  rating = rating()
  ping?: number
  status: Connection = 'Offline'
  error = ''
  input: InputMode = 'pointer'
  get inputClass(): InputClass { return this.input === 'pointer' ? 'pointer' : 'motion_or_phone' }
  get connected() { return this.status === 'Connected' && this.room?.stage === 'live' }
  get remaining() { return Math.max(0, Math.ceil((this.expires - performance.now()) / 1000)) }

  constructor(private callbacks: Callbacks, provider: InputProvider) { this.provider = provider }
  select(mode: InputMode, provider: InputProvider) { this.input = mode; this.provider = provider }
  private send(msg: PlayerRequest) {
    if (this.socket?.readyState === WebSocket.OPEN && this.socket.bufferedAmount < 64000) this.socket.send(JSON.stringify(msg))
  }
  private fail(message: string) {
    const ended = this.active
    this.release()
    this.status = ended ? 'Ended' : 'Offline'
    this.room = undefined
    this.error = message
    this.callbacks.notify()
  }
  private release() {
    clearTimeout(this.timeout); clearTimeout(this.retry); clearInterval(this.monitor)
    if (this.socket) {
      this.socket.onopen = this.socket.onclose = this.socket.onerror = this.socket.onmessage = null
      this.socket.close()
      this.socket = undefined
    }
  }
  close() {
    this.send({ type: 'leave' })
    this.release()
    this.room = this.frame = this.ping = this.lastSwing = undefined
    this.status = 'Offline'; this.error = ''
    this.active = this.wasScored = false
    this.n = this.expires = this.lastSent = 0
  }
  connect(url: string, action: JoinAction, code: string, open: boolean) {
    this.close()
    if (!url) return this.fail(unavailable)
    this.url = url
    const input = this.inputClass
    this.open(action === 'quick' ? { type: 'quick', open, input } : action === 'join' ? { type: 'join', code, input } : { type: 'create', input })
  }
  private reconnect() {
    this.release()
    if (!this.room) return this.fail(unavailable)
    const now = performance.now()
    if (!this.expires) this.expires = now + 15000
    if (now >= this.expires) return this.fail('Reconnect window closed.')
    this.status = 'Reconnecting'
    this.callbacks.notify()
    const { code, token } = this.room
    this.retry = window.setTimeout(() => this.open({ type: 'reconnect', code, token }), 700)
  }
  private open(hello: PlayerRequest) {
    this.status = hello.type === 'reconnect' ? 'Reconnecting' : 'Connecting'
    this.callbacks.notify()
    try {
      const ws = this.socket = new WebSocket(this.url)
      this.timeout = window.setTimeout(() => this.reconnect(), 5200)
      ws.onopen = () => {
        this.lastPong = performance.now()
        this.send(hello)
        this.send({ type: 'ping', time: this.lastPong })
        this.monitor = window.setInterval(() => {
          const now = performance.now()
          if (now - this.lastPong > 6000) { this.reconnect(); return }
          this.send({ type: 'ping', time: now })
        }, 1400)
      }
      ws.onclose = ws.onerror = () => this.reconnect()
      ws.onmessage = ({ data }: MessageEvent<string>) => {
        const m = parseResponse(data)
        if (!m) return
        if (m.type === 'pong') {
          this.lastPong = performance.now()
          this.ping = Math.round(this.lastPong - m.time)
          return
        }
        if (m.type === 'error') return this.fail(m.message)
        if (m.type === 'left') return this.fail('The room closed. Your opponent left or the connection expired.')
        if (m.type === 'snapshot') { this.receive(m); return }
        clearTimeout(this.timeout)
        if (m.type === 'queued') this.status = 'Queued'
        if (m.type === 'room') {
          const start = m.stage === 'live' && (!this.active || this.room?.stage === 'finished')
          this.status = 'Connected'
          this.expires = m.stage === 'grace' ? performance.now() + m.grace : 0
          this.room = m
          if (start) {
            this.active = true; this.wasScored = false; this.frame = undefined
            this.callbacks.start()
          }
        }
        this.callbacks.notify()
      }
    } catch { this.fail(unavailable) }
  }
  private receive(m: Snapshot) {
    if (!this.active || this.frame && m.n <= this.frame.n) return
    this.frame = m
    this.updatedAt = performance.now()
    for (const e of m.events) this.callbacks.sound(e)
    if (m.phase === 'gameover' && !this.wasScored && this.room?.ranked) {
      this.rating = elo(this.rating, m.score[0] > m.score[1])
      this.wasScored = true
      try { localStorage.setItem(key, String(this.rating)) } catch { /* Session rating remains available. */ }
    }
  }
  ready() { this.send({ type: this.room?.stage === 'finished' ? 'rematch' : 'ready' }) }
  serve() { if (this.connected) this.send({ type: 'serve' }) }
  advance(s: GameState, dt: number) {
    const now = performance.now()
    if (this.provider.guide) {
      const p = s.ball.position, v = s.ball.velocity
      const incoming = s.phase === 'live' && s.hitter === 'ai' && v.z > 0
      const until = incoming ? clamp((s.player.position.z - p.z) / v.z, 0, 0.8) : 0
      this.provider.guide(p.x + v.x * until, incoming, dt)
    }
    if (this.connected && now - this.lastSent >= 32) {
      const hand: InputSample = { ...this.provider.read(clamp((now - this.lastSent) / 1000, 0.001, 0.08)) }
      this.lastSent = now
      if (hand.swing?.id === this.lastSwing) delete hand.swing
      if (hand.swing) this.lastSwing = hand.swing.id
      this.send({ type: 'input', n: this.n++, hand })
    }
    const m = this.frame
    if (!m) return
    const redraw = s.phase !== m.phase || s.rally !== m.rally || s.speed !== m.speed || s.server !== m.server ||
      s.score.player !== m.score[0] || s.score.ai !== m.score[1]
    const blend = 1 - Math.exp(-Math.min(dt, 0.12) * 42)
    const lead = m.phase === 'live' && this.connected ? clamp((now - this.updatedAt + (this.ping ?? 0) * 0.5) / 1000, 0, 0.068) : 0
    const [x,y,z,vx,vy,vz,sx,sy,sz] = m.ball
    const p = s.ball.position, v = s.ball.velocity, w = s.ball.spin
    const k = s.phase === m.phase ? blend : 1
    p.x += (x + vx * lead - p.x) * k
    p.y += (y + vy * lead - p.y) * k
    p.z += (z + vz * lead - p.z) * k
    v.x = vx; v.y = vy; v.z = vz
    w.x = sx; w.y = sy; w.z = sz
    smoothPaddle(s.player, m.player, blend); smoothPaddle(s.ai, m.ai, blend)
    if (s.phase !== 'freeze' && m.phase === 'freeze' && m.point === 'player' && m.hitter === 'player' && m.pending === 'return') s.stats.winners++
    if (m.hitter === 'player') s.stats.fastest = Math.max(s.stats.fastest, m.speed)
    s.rally = m.rally; s.speed = m.speed; s.time = m.time; s.elapsed = m.elapsed
    s.phase = m.phase; s.pending = m.pending; s.hitter = m.hitter; s.point = m.point; s.reason = m.reason; s.server = m.server
    s.score.player = m.score[0]; s.score.ai = m.score[1]
    s.stats.longest = Math.max(s.stats.longest, m.rally)
    if (redraw) this.callbacks.notify()
  }
}
function smoothPaddle(p: PaddleState, hand: PaddleWire, k: number) {
  p.position.x += (hand[0] - p.position.x) * k
  p.position.y += (hand[1] - p.position.y) * k
  p.tilt += (hand[2] - p.tilt) * k
  p.stroke += (hand[3] - p.stroke) * k
}
