import { MultiplayerClient } from './net/multiplayerClient'
import { ControllerBridge } from './net/controllerBridge'
import { pairingCode } from './net/controllerProtocol'
import { PhoneInputProvider } from './core/phoneInput'
import { makeGhost, type Ghost } from './core/ghost'
import { lastAnalysis, saveAnalysis, saveBest } from './storage/analysis'
import { SoundEngine } from './audio/soundEngine'
import { GameEngine } from './core/engine'
import { PointerInputProvider, type InputProvider } from './core/input'
import type { GameEvent, InputMode } from './core/types'
import { WorkoutSession, type WorkoutPlan } from './core/workout'
import { Impacts } from './scene/Effects'
import { readRecords, record, save, type Preferences } from './storage/preferences'
import { progressAfter, readProgress, saveProgress } from './storage/progression'
import { saveWorkout } from './storage/workoutLog'
import { MotionSession } from './vision/motionSession'
import { FrameTelemetry } from './core/telemetry'

export class StudioSession {
  readonly telemetry = new FrameTelemetry()
  readonly input = new PointerInputProvider()
  readonly audio = new SoundEngine()
  readonly impacts = new Impacts()
  readonly game = new GameEngine(this.input, e => this.event(e))
  readonly motion: MotionSession
  readonly phone = new PhoneInputProvider()
  readonly bridge: ControllerBridge
  readonly online: MultiplayerClient
  code = pairingCode()
  records = readRecords()
  progress = readProgress()
  analysis = lastAnalysis()
  best?: Ghost
  private provider: InputProvider = this.input
  private kind: InputMode = 'pointer'
  private plan?: WorkoutPlan

  constructor(readonly notify: () => void) {
    this.motion = new MotionSession(this.game, notify)
    this.online = new MultiplayerClient({ notify, start: () => {
      const input = this.online.input
      this.kind = input
      this.game.setInput(this.provider)
      this.game.network = this.online
      this.game.start({ mode: 'match', length: 11, difficulty: 'Club', color: 'crimson', input })
    }, sound: e => {
      this.audio.play(e); this.impacts.hit(e)
      if (e.kind === 'paddle' && e.z > 0 && this.kind === 'phone') this.bridge.send({ type: 'impact' })
    } }, this.input)
    this.bridge = new ControllerBridge({ role: 'host', onData: data => {
      if (data.type === 'sensor') this.phone.sensor(data)
      if (data.type === 'trigger' && this.kind === 'phone') {
        this.phone.trigger()
        this.game.serve()
      }
    }, onChange: () => {
      if (!this.bridge.paired) { this.phone.reset(); if (this.kind === 'phone') this.game.pause() }
      notify()
    } })
  }
  private event(event: GameEvent) {
    const s = this.game.state
    if ('speed' in event) {
      this.impacts.hit(event)
      if (this.kind === 'phone' && event.kind === 'paddle' && s.hitter === 'player') this.bridge.send({ type: 'impact' })
      if (!s.demo || event.kind === 'paddle' || event.kind === 'table') this.audio.play(event)
      return
    }
    if (!this.game.network && this.bridge.status !== 'Loopback' && !this.motion.demo && !s.demo && (event.kind === 'finish' || s.phase === 'freeze')) {
      this.records = record(this.records, s, event.kind === 'finish')
      save('records', this.records)
      const w = this.game.workout
      if (event.kind === 'finish') {
        this.progress = progressAfter(this.progress, s, w)
        saveProgress(this.progress)
        if (this.game.shots.shots.length) {
          this.analysis = this.game.shots
          saveAnalysis(this.analysis)
          const hiit = w?.timed && w.phase === 'complete' ? { ...w.plan, strokes: w.stats.strokes } : undefined
          const ghost = makeGhost(this.analysis.shots, s.stats.longest, hiit)
          if (ghost) this.best = saveBest(ghost)
        }
      }
      if (w && event.kind === 'finish' && w.stats.active > 0) {
        saveWorkout({ ...w.stats, longest: s.stats.longest, mode: w.plan.mode, at: Date.now() })
      }
    }
    this.notify()
  }
  selectOnline(kind: InputMode) {
    if (kind === 'pointer') { this.motion.stop(); this.unpair() }
    if (kind === 'motion') this.unpair()
    this.provider = kind === 'phone' ? this.phone : kind === 'motion' && this.motion.input ? this.motion.input : this.input
    this.phone.reset()
    this.online.select(kind, this.provider)
    this.notify()
  }
  private reset() {
    this.input.reset(); this.input.move(0, 0, 0); this.impacts.reset()
  }
  start(p: Preferences, provider: InputProvider = this.input, kind: InputMode = 'pointer', plan?: WorkoutPlan, ghost?: Ghost) {
    this.online.close(); this.game.network = undefined
    this.best = undefined
    if (kind !== 'phone') this.unpair()
    if (kind === 'pointer') this.motion.stop()
    this.provider = provider; this.kind = kind; this.plan = plan
    this.audio.unlock()
    this.reset()
    this.game.setInput(provider)
    this.game.start({ mode: plan ? 'rally' : p.mode, difficulty: p.difficulty, color: p.color, length: p.length, style: p.style,
      input: kind, pace: p.pace }, false, plan && new WorkoutSession(plan), this.motion.input?.hand ?? (kind === 'phone' ? this.phone.hand : plan?.hand), ghost)
  }
  train(p: Preferences, plan: WorkoutPlan) { this.start(p, this.provider, this.kind, plan) }
  rematch(p: Preferences) { this.start({ ...p, mode: this.game.state.demo ? p.mode : this.game.state.config.mode }, this.provider, this.kind, this.plan, this.game.ghost) }
  unpair() {
    if (this.bridge.status !== 'Disconnected') this.code = pairingCode()
    this.bridge.close(); this.phone.footwork = undefined; this.phone.reset()
  }
  exit() {
    this.game.network = undefined; this.online.close(); this.online.select('pointer', this.input)
    this.unpair()
    this.motion.stop()
    this.reset()
    this.provider = this.input; this.kind = 'pointer'; this.plan = undefined
    this.game.setInput(this.input); this.game.landing()
  }
  dispose() { this.online.close(); this.unpair(); this.motion.stop(); this.audio.dispose() }
}
