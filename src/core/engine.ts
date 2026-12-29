import { Opponent, profiles, type OpponentController } from './ai'
import { BASELINE, STEP, clamp } from './constants'
import type { InputProvider } from './input'
import { createBall, drive, integrate, intersect, length, rebound, vector } from './physics'
import type { Sweep } from './physics'
import { bounce, crossed, fault, matchWon, opposite, out, serverAt, sign } from './rules'
import type { GameEvent, GameState, InputSample, MatchConfig, PaddleState, Side, SoundEvent } from './types'

export const defaultConfig: MatchConfig = { mode: 'match', difficulty: 'Club', color: 'crimson', length: 11 }
function paddle(z: number): PaddleState {
  return { position: vector(0, 1, z), previous: vector(0, 1, z), velocity: vector(), tilt: 0, stroke: 0 }
}
function initial(config: MatchConfig, demo: boolean): GameState {
  return {
    config, demo, phase: 'ready', paused: false, ball: createBall(), player: paddle(BASELINE), ai: paddle(-BASELINE),
    server: 'player', hitter: 'player', pending: 'server', serving: true, score: { player: 0, ai: 0 },
    speed: 0, rally: 0, stats: { fastest: 0, longest: 0, winners: 0 }, point: null, reason: '',
    time: 0, elapsed: 0, slow: 0,
  }
}

function track(paddle: PaddleState, x: number, y: number, max: number, dt: number) {
  const { position: p, previous, velocity } = paddle
  Object.assign(previous, p)
  const dx = x - p.x, dy = y - p.y
  const blend = Math.min(1, max * dt / (Math.hypot(dx, dy) || 1))
  velocity.x = dx * blend / dt
  velocity.y = dy * blend / dt
  p.x += velocity.x * dt
  p.y += velocity.y * dt
  paddle.stroke = Math.max(0, paddle.stroke - dt * 3.8)
  paddle.tilt += (clamp(-velocity.x * 0.12, -0.42, 0.42) - paddle.tilt) * dt * 12
}

export class GameEngine {
  state = initial(defaultConfig, true)
  private accumulator = 0
  private opponent: OpponentController
  private prev = vector()
  private trial = createBall()
  private contact: Sweep = { t: 1, kind: 'none' }
  private tease = false
  private lastPreview = 0
  private queued = false

  constructor(private input: InputProvider, private emit: (event: GameEvent) => void, opponent: OpponentController = new Opponent(Math.random)) {
    this.opponent = opponent
    this.ready()
  }

  private change() { this.emit({ kind: 'change' }) }
  private impact(kind: SoundEvent['kind']) {
    const { position: { x, z }, spin, velocity } = this.state.ball
    this.emit({ kind, x, z, speed: length(velocity), spin: length(spin) })
  }

  start(config: MatchConfig, demo = false) {
    this.state = initial({ ...config }, demo)
    this.tease = false
    this.queued = false
    this.accumulator = 0
    this.ready()
    this.change()
  }
  landing() { this.start(defaultConfig, true) }
  preview() {
    if (!this.state.demo) return
    this.tease = true
    this.lastPreview = this.state.time
  }
  pause() {
    if (this.state.phase === 'gameover' || this.state.demo || this.state.paused) return
    this.state.paused = true
    this.change()
  }
  resume() { this.state.paused = false; this.change() }
  finish() {
    if (this.state.phase === 'gameover' || this.state.demo) return
    this.state.phase = 'gameover'
    this.state.paused = false
    this.emit({ kind: 'finish' })
  }
  serve() {
    const s = this.state
    if (s.phase !== 'ready' || s.paused || s.server !== 'player') return
    this.queued = true
  }

  private ready() {
    const s = this.state
    s.phase = 'ready'
    s.elapsed = 0
    s.slow = 0
    s.point = null
    s.rally = 0
    s.reason = ''
    s.serving = true
    s.pending = 'server'
    s.server = serverAt(s.score.player, s.score.ai, s.config.length)
    s.hitter = s.server
    this.opponent.reset()
    this.tease = false
    this.queued = false
    s.ball = createBall()
    this.placeBall()
  }
  private placeBall() {
    const { server, ball: { position: p }, demo, phase, elapsed, time } = this.state
    const t = phase === 'toss' ? elapsed / 0.36 : 0
    p.x = clamp(this.state[server].position.x, -0.65, 0.65)
    const handZ = BASELINE - 0.045
    p.z = sign(server) * (demo ? 1.17 + (handZ - 1.17) * t : handZ)
    p.y = 1.07 + t * (1 - t) * 0.82 + (demo ? 0.038 * Math.sin(time * 1.8) : 0.008 * Math.sin(time * 4))
  }

  private launch() {
    const s = this.state
    const { position: p, velocity: v, spin: w } = s.ball
    const dir = -sign(s.server)
    const aim = s.server === 'ai' ? this.opponent.serveAim(s) : -p.x * 0.32
    v.z = dir * 4.32
    v.y = -1.78
    v.x = (aim - p.x) * 1.85
    w.x = dir * 28
    s.phase = 'live'
    s.elapsed = 0
    this.strike()
  }
  private strike() {
    const s = this.state
    s[s.hitter].stroke = 1
    s.speed = Math.round(length(s.ball.velocity) * 3.6)
    if (s.hitter === 'player') {
      s.stats.fastest = Math.max(s.stats.fastest, s.speed)
      this.opponent.react(profiles[s.config.difficulty], s.demo || s.config.mode === 'rally')
    } else this.opponent.reset()
    this.impact('paddle')
    if (!s.demo) this.change()
  }
  private hit(side: Side, hand: InputSample) {
    const s = this.state
    if (s.demo && side === 'player' && s.time - this.lastPreview > 2.5) {
      this.ready()
      return
    }
    if (s.pending !== 'return') {
      fault(s, side, 'Volley')
      return
    }
    s.hitter = side
    s.pending = 'cross'
    s.serving = false
    s.rally++
    s.stats.longest = Math.max(s.rally, s.stats.longest)
    const { position: p, spin: w } = s.ball
    let x = 0, pace = 4.4, depth = 0.87
    w.z = 0
    if (s.demo) {
      w.x = -sign(side) * 40
      w.y = 0
      x = side === 'ai' ? 0.26 : clamp(-0.13 + hand.vx * 0.09, -0.4, 0.4)
      if (side === 'player') pace += Math.min(1.4, Math.abs(hand.vy))
    } else if (side === 'player') {
      const brush = Math.hypot(hand.vx, hand.vy)
      const lift = clamp(hand.vy * 0.56, -1, 1)
      w.x = -50 - lift * 345
      w.y = -hand.vx * 42
      x = clamp(p.x * 0.28 + (p.x - s.player.position.x) * 1.6 + hand.vx * 0.17, -0.7, 0.7)
      pace = 5.15 + Math.min(5.8, brush * 1.45) + (hand.pressed ? 1.85 : 0)
      depth = clamp(0.8 + 0.074 * brush + (hand.pressed ? 0.12 : 0), 0.75, 1.22)
    } else {
      const shot = this.opponent.shot(s)
      x = shot.x
      depth = shot.depth
      pace = shot.pace
      w.x = shot.spinX
      w.y = shot.spinY
    }
    drive(s.ball, x, -sign(side) * depth, pace, this.trial)
    s.elapsed = 0
    this.strike()
  }

  private hands(hand: InputSample, dt: number) {
    const s = this.state
    const { position: p, velocity: v } = s.ball
    const profile = profiles[s.config.difficulty]
    const returning = s.phase === 'live' && s.hitter === 'ai'
    let x = clamp(hand.x, -1.08, 1.08)
    let y = clamp(hand.y + 1.025, 0.795, 1.46)
    if (s.demo) {
      x = 0.36 + x * 0.35
      y = 1.06 + hand.y * 0.35
    }
    if (returning) {
      const approach = clamp((p.z - 0.14) / 1.19, 0, 1)
      const range = s.demo ? 1.5 : s.config.mode === 'rally' || s.config.difficulty === 'Chill' ? 0.32 : 0.24
      const reach = clamp(1.45 - Math.abs(x - p.x) / range, 0, 1)
      x += (p.x - x) * approach * reach * (s.demo ? 1 : 0.63)
      y += (p.y + v.y * 0.012 - y) * approach * (s.demo ? 1 : 0.88)
    }
    if (s.phase === 'live' && !returning) this.opponent.update(s.ball, profile, dt)
    track(s.player, x, y, 6.8, dt)
    track(s.ai, this.opponent.x, this.opponent.y, s.demo ? 3 : profile.speed, dt)
  }

  private flight(hand: InputSample, dt: number) {
    const s = this.state
    const { position: p, velocity: v } = s.ball
    const receiver = opposite(s.hitter)
    Object.assign(this.prev, p)
    integrate(s.ball, dt)
    const radius = receiver === 'ai' ? 0.101 : 0.124
    intersect(this.prev, p, s[receiver], radius, this.contact)
    const { kind, t } = this.contact
    if (kind !== 'none' && kind !== 'cross') {
      p.x = this.prev.x + (p.x - this.prev.x) * t
      p.y = this.prev.y + (p.y - this.prev.y) * t
      p.z = this.prev.z + (p.z - this.prev.z) * t
    }
    switch (kind) {
      case 'net':
        this.impact('net')
        v.z *= -0.16
        v.y *= 0.22
        fault(s, s.hitter, 'Net')
        break
      case 'table':
        this.impact('table')
        bounce(s)
        rebound(s.ball)
        break
      case 'edge':
        this.impact('table')
        out(s)
        break
      case 'cross': crossed(s); break
      case 'paddle': this.hit(receiver, hand); break
    }
    if (Math.abs(p.z) > 1.83 || Math.abs(p.x) > 1.6 || p.y < 0.52 || s.elapsed > 3.5) out(s)
    if (s.point) {
      this.impact('point')
      if (!s.demo) this.change()
    }
  }

  private step(dt: number) {
    const s = this.state
    const hand = this.input.read(dt)
    s.time += dt
    s.elapsed += dt
    this.hands(hand, dt)
    switch (s.phase) {
      case 'ready':
        this.placeBall()
        if (this.queued || (s.demo && this.tease && s.elapsed > 0.6) || (s.server === 'ai' && s.elapsed >= 1.1)) {
          s.phase = 'toss'
          s.elapsed = 0
          this.impact('serve')
          if (!s.demo) this.change()
        }
        break
      case 'toss':
        this.placeBall()
        if (s.elapsed >= 0.36) this.launch()
        break
      case 'live': this.flight(hand, dt); break
      case 'freeze': {
        const slowed = s.slow > 0
        s.slow = Math.max(0, s.slow - dt)
        if (s.elapsed < 0.32 || slowed) integrate(s.ball, dt * (slowed ? 0.38 : 1))
        if (s.elapsed > (s.demo ? 0.6 : 1.23)) {
          if (matchWon(s)) this.finish()
          else { this.ready(); if (!s.demo) this.change() }
        }
        break
      }
    }
  }

  advance(delta: number) {
    if (this.state.paused || this.state.phase === 'gameover') return
    this.accumulator += clamp(delta, 0, 0.05)
    while (this.accumulator + 1e-10 >= STEP) {
      this.step(STEP)
      this.accumulator -= STEP
    }
  }
}
