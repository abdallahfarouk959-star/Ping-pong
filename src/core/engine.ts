import { networkTarget, type NetworkDriver, type NetworkSeats } from './network'
import { ReplayPlayer, ReplayRecorder, type ReplayClip } from './replay'
import { ShotTracker } from './coach'
import type { Ghost } from './ghost'
import { Opponent, profiles, type OpponentController } from './ai'
import { BASELINE, RADIUS, STEP, clamp } from './constants'
import type { InputProvider } from './input'
import { SwingWindow, createBall, drive, integrate, intersect, length, rebound, vector } from './physics'
import type { WorkoutSession } from './workout'
import type { Sweep } from './physics'
import { bounce, crossed, fault, matchWon, opposite, out, serverAt, sign } from './rules'
import type { GameEvent, GameState, Hand, InputSample, MatchConfig, PaddleState, Side, SoundEvent } from './types'

const sides = ['player','ai'] as const
export const defaultConfig: MatchConfig = { mode: 'match', difficulty: 'Club', color: 'crimson', length: 11, style: 'All-Rounder' }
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
  private swing = new SwingWindow()
  private remoteSwing = new SwingWindow()
  private aim = { x: 0, y: 0 }
  private late = 0
  network?: NetworkDriver
  seats?: NetworkSeats
  readonly replay = new ReplayRecorder()
  playback?: ReplayPlayer
  ghost?: Ghost
  shots = new ShotTracker()
  get view() { return this.playback?.state ?? this.state }
  watch(clip?: ReplayClip) {
    this.playback = clip ? new ReplayPlayer(clip, this.state) : undefined
    this.change()
  }
  workout?: WorkoutSession
  get body() { return this.input.body }
  get motion() { return this.state.config.input === 'motion' || this.state.config.input === 'phone' }
  get pace() { return this.motion ? clamp(this.state.config.pace ?? 0.72, 0.6, 1) : 1 }
  setInput(input: InputProvider) { this.input = input; this.swing = new SwingWindow() }

  constructor(private input: InputProvider, private emit: (event: GameEvent) => void, opponent: OpponentController = new Opponent(Math.random)) {
    this.opponent = opponent
    this.ready()
  }

  private change() { this.emit({ kind: 'change' }) }
  private impact(kind: SoundEvent['kind']) {
    const { position: { x, z }, spin, velocity } = this.state.ball
    const s = this.state
    const matchPoint = s.config.mode === 'match' && !matchWon(s) && s.score.ai !== s.score.player &&
      Math.max(s.score.player, s.score.ai) >= s.config.length - 1
    this.emit({ kind, x, z, speed: length(velocity), spin: length(spin), brush: -spin.x * sign(s.hitter), matchPoint })
  }

  start(config: MatchConfig, demo = false, workout?: WorkoutSession, hand: Hand = 'Right', ghost?: Ghost) {
    this.playback = undefined
    this.ghost = ghost
    if (!demo) {
      this.replay.reset()
      this.shots = new ShotTracker(hand)
    }
    this.workout = workout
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
    if (this.network || this.state.phase === 'gameover' || this.state.demo || this.state.paused) return
    this.state.paused = true
    this.change()
  }
  resume() { this.state.paused = false; this.change() }
  finish() {
    if (this.state.phase === 'gameover' || this.state.demo) return
    this.replay.seal(this.state)
    this.state.phase = 'gameover'
    this.state.paused = false
    this.emit({ kind: 'finish' })
  }
  serve(side: Side = 'player') {
    if (this.network) { this.network.serve(); return }
    const s = this.state
    if (s.phase !== 'ready' || s.paused || s.server !== side) return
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
    this.late = 0
    this.swing.reset()
    this.remoteSwing.reset()
    s.server = this.workout ? 'ai' : serverAt(s.score.player, s.score.ai, s.config.length)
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

  private feed() {
    const s = this.state
    if (!this.workout) return
    const shot = this.workout.feed()
    const { position: p, spin } = s.ball
    p.x = s.ai.position.x = 0
    p.y = s.ai.position.y = 1.03
    p.z = -BASELINE
    spin.x = shot.spinX
    spin.y = shot.spinY
    drive(s.ball, shot.x, shot.depth, shot.pace, this.trial)
    s.pending = 'cross'
    s.serving = false
    s.phase = 'live'
    s.elapsed = 0
    this.strike()
  }
  private launch() {
    const s = this.state
    const { position: p, velocity: v, spin: w } = s.ball
    const dir = -sign(s.server)
    const aim = s.server === 'ai' && !this.seats ? this.opponent.serveAim(s) : -p.x * 0.32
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
    } else if (side === 'player' || this.seats) {
      this.workout?.contact(hand.swing, s.rally, p.x)
      const brush = Math.hypot(hand.vx, hand.vy)
      const lift = clamp(hand.vy * 0.56, -1, 1)
      w.x = (-50 - lift * 345) * sign(side)
      w.y = -hand.vx * 42
      x = clamp(p.x * 0.28 + (p.x - s[side].position.x) * 1.6 + sign(side) * hand.vx * 0.17, -0.7, 0.7)
      pace = 5.15 + Math.min(5.8, brush * 1.45) + (hand.pressed ? 1.85 : 0)
      depth = clamp(0.8 + 0.074 * brush + (hand.pressed ? 0.12 : 0), 0.75, 1.22)
      if (hand.swing) {
        const { spin, speed, vx, vy } = hand.swing
        const rotation = clamp(80 + Math.abs(vy) * 72, 90, 360)
        w.x = (spin === 'Topspin' ? -rotation : spin === 'Slice' ? rotation * 0.74 : -38) * sign(side)
        w.y = clamp(-vx * (spin === 'Sidespin' ? 85 : 28), -320, 320)
        pace = clamp(4.2 + speed * 1.24, 4.6, 11.4)
        depth = clamp(0.73 + speed * 0.075, 0.76, 1.21)
        x = clamp(p.x * 0.34 + sign(side) * vx * 0.14, -0.65, 0.65)
      }
    } else {
      const shot = this.workout?.feed() ?? this.opponent.shot(s)
      if (this.ghost && !this.workout?.timed) {
        const marks = this.ghost.marks
        const [tx, tz, speed] = marks[Math.floor(s.rally / 2) % marks.length]
        shot.x = clamp(tx / 1000, -0.69, 0.69)
        shot.depth = clamp(tz / 1000, 0.44, 1.23)
        shot.pace = clamp(speed / 3.6, 3.6, 9.6)
      }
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

  private networkHands(dt: number, seats: NetworkSeats) {
    const s = this.state
    for (const side of sides) {
      const sample = seats[side].read(dt / this.pace)
      networkTarget(s, side, sample, seats[side].inputClass, this.aim)
      track(s[side], this.aim.x, this.aim.y, 6.8, dt)
      if (seats[side].inputClass !== 'pointer') {
        const gesture = side === 'player' ? this.swing : this.remoteSwing
        gesture.sample(sample, dt / this.pace, sign(side))
      }
    }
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
      if (!this.motion) x += (p.x - x) * approach * reach * (s.demo ? 1 : 0.63)
      y += (p.y + v.y * 0.012 - y) * approach * (s.demo ? 1 : this.motion ? 0.44 : 0.88)
    }
    if (s.phase === 'live' && !returning) this.opponent.update(s.ball, profile, dt)
    track(s.player, x, y, 6.8, dt)
    const blocking = !s.demo && !this.workout && s.config.style === 'Blocker' && !s.serving
    s.ai.position.z = blocking ? -1.39 : -BASELINE
    track(s.ai, this.opponent.x, this.opponent.y, s.demo ? 3 : this.workout ? 4.4 : profile.speed, dt)
  }

  private flight(hand: InputSample, dt: number) {
    const s = this.state
    const { position: p, velocity: v } = s.ball
    const receiver = opposite(s.hitter)
    const network = !!this.seats
    const gesture = receiver === 'player' ? this.swing : this.remoteSwing
    const gesturing = this.seats ? this.seats[receiver].inputClass !== 'pointer' : receiver === 'player' && this.motion
    const timed = (gesturing || network) && s.pending === 'return'
    const waiting = timed && (gesture.waiting || this.late > 0)
    Object.assign(this.prev, p)
    if (!waiting) integrate(s.ball, dt)
    const radius = receiver === 'ai' && !network ? 0.101 : 0.124
    intersect(this.prev, p, timed ? null : s[receiver], radius, this.contact)
    if (timed && this.contact.kind === 'none') {
      const dir = sign(receiver), pad = s[receiver].position, plane = pad.z - dir * RADIUS
      if (!waiting && this.prev.z * dir <= plane * dir && p.z * dir >= plane * dir) {
        p.z = plane
        if (gesturing) gesture.cross(network ? 0.14 : 0.055 + (this.input.forgiveness ?? 0) * 0.055)
        else this.late = 0.14
      }
      if (gesturing) {
        const swing = gesture.contact(p, pad, dt / this.pace, network ? 0 : this.input.forgiveness ?? 0)
        if (swing) this.hit(receiver, { ...hand, swing })
        else if (waiting && !gesture.waiting) out(s)
      } else if (this.late > 0) {
        this.late -= dt / this.pace
        if (Math.hypot(p.x - pad.x, (p.y - pad.y) * 0.89) <= radius) {
          this.late = 0; this.hit(receiver, hand)
        } else if (this.late <= 0) out(s)
      }
    }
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
        if (!s.demo) this.shots.bounce(s)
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
      if (!s.demo) { this.shots.point(s); this.replay.seal(s) }
      this.impact('point')
      if (!s.demo) this.change()
    }
  }

  private step(dt: number) {
    const s = this.state
    if (!this.seats && this.input.guide) {
      const p = s.ball.position, v = s.ball.velocity
      const incoming = s.phase === 'live' && s.hitter === 'ai' && v.z > 0
      const until = incoming ? clamp((BASELINE - p.z) / v.z, 0, 0.8) : 0
      this.input.guide(p.x + v.x * until, incoming, dt / this.pace)
    }
    if (this.seats) this.networkHands(dt, this.seats)
    const hand = this.seats ? this.seats[opposite(s.hitter)].read(0) : this.input.read(dt / this.pace)
    if (!this.seats && this.motion) this.swing.sample(hand, dt / this.pace)
    s.time += dt
    s.elapsed += dt
    if (!this.seats) this.hands(hand, dt)
    switch (s.phase) {
      case 'ready':
        this.placeBall()
        if (this.workout) {
          if (s.elapsed >= 0.72 * this.pace) this.feed()
          break
        }
        if (this.queued || (s.demo && this.tease && s.elapsed > 0.6) || (!this.seats && s.server === 'ai' && s.elapsed >= 1.1)) {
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
        if (s.elapsed > (s.demo ? 0.6 : this.workout ? 0.46 * this.pace : 1.23)) {
          if (matchWon(s)) this.finish()
          else { this.ready(); if (!s.demo) this.change() }
        }
        break
      }
    }
  }

  advance(delta: number) {
    if (this.playback) { this.playback.advance(delta); return }
    if (this.network) { this.network.advance(this.state, delta); return }
    if (this.state.paused || this.state.phase === 'gameover') return
    const dt = clamp(delta, 0, 0.05)
    if (this.workout) {
      this.workout.footwork(this.body?.x)
      const phase = this.workout.advance(dt)
      if (phase === 'complete') { this.finish(); return }
      if (phase) { this.replay.seal(this.state); this.ready(); this.impact(phase); this.change() }
      if (this.workout.phase === 'rest') return
    }
    this.accumulator += dt * this.pace
    while (this.accumulator + 1e-10 >= STEP) {
      this.step(STEP)
      if (!this.state.demo && !this.seats) this.replay.capture(this.state)
      this.accumulator -= STEP
    }
  }
}
