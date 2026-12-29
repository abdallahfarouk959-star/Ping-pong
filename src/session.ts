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
  records = readRecords()
  progress = readProgress()
  private provider: InputProvider = this.input
  private kind: InputMode = 'pointer'
  private plan?: WorkoutPlan

  constructor(readonly notify: () => void) {
    this.motion = new MotionSession(this.game, notify)
  }
  private event(event: GameEvent) {
    const s = this.game.state
    if ('speed' in event) {
      this.impacts.hit(event)
      if (!s.demo || event.kind === 'paddle' || event.kind === 'table') this.audio.play(event)
      return
    }
    if (!this.motion.demo && !s.demo && (event.kind === 'finish' || s.phase === 'freeze')) {
      this.records = record(this.records, s, event.kind === 'finish')
      save('records', this.records)
      const w = this.game.workout
      if (event.kind === 'finish') {
        this.progress = progressAfter(this.progress, s, w)
        saveProgress(this.progress)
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
  start(p: Preferences, provider: InputProvider = this.input, kind: InputMode = 'pointer', plan?: WorkoutPlan) {
    if (kind === 'pointer') this.motion.stop()
    this.provider = provider; this.kind = kind; this.plan = plan
    this.audio.unlock()
    this.reset()
    this.game.setInput(provider)
    this.game.start({ mode: plan ? 'rally' : p.mode, difficulty: p.difficulty, color: p.color, length: p.length, style: p.style,
      input: kind, pace: p.pace }, false, plan && new WorkoutSession(plan))
  }
  rematch(p: Preferences) { this.start(p, this.provider, this.kind, this.plan) }
  exit() {
    this.motion.stop()
    this.reset()
    this.provider = this.input; this.kind = 'pointer'; this.plan = undefined
    this.game.setInput(this.input); this.game.landing()
  }
  dispose() { this.motion.stop(); this.audio.dispose() }
}
