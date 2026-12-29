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

export class StudioSession {
  readonly input = new PointerInputProvider()
  readonly audio = new SoundEngine()
  readonly impacts = new Impacts()
  readonly game = new GameEngine(this.input, e => this.event(e))
  readonly motion: MotionSession
  readonly phone = new PhoneInputProvider()
  readonly bridge: ControllerBridge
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
    if (this.bridge.status !== 'Loopback' && !this.motion.demo && !s.demo && (event.kind === 'finish' || s.phase === 'freeze')) {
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
  private reset() {
    this.input.reset(); this.input.move(0, 0, 0); this.impacts.reset()
  }
  start(p: Preferences, provider: InputProvider = this.input, kind: InputMode = 'pointer', plan?: WorkoutPlan, ghost?: Ghost) {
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
    this.unpair()
    this.motion.stop()
    this.reset()
    this.provider = this.input; this.kind = 'pointer'; this.plan = undefined
    this.game.setInput(this.input); this.game.landing()
  }
  dispose() { this.unpair(); this.motion.stop(); this.audio.dispose() }
}
