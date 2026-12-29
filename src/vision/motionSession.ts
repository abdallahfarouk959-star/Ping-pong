import { Calibration, insideGuide, PoseInputProvider, type PoseFrame } from '../core/poseInput'
import type { GameEngine } from '../core/engine'
import type { Hand } from '../core/types'
import { PoseCapture } from './capture'
import type { Lighting } from './lighting'
import { DemoPilot, mockHome } from './mockPoseStream'
import type { Progress } from './poseModel'

export class MotionSession {
  private calibration = new Calibration()
  private capture?: PoseCapture
  private timer = 0
  private count = 0
  private previous = 0
  private last = 0
  private pilot = new DemoPilot()
  frame: PoseFrame = { time: 0, points: [] }
  input?: PoseInputProvider
  progress: Progress = { text: '', value: 0 }
  error = ''
  light: Lighting = 'Good'
  fps = 0
  inference = 0
  demo = false
  hand: Hand = 'Right'
  get inGuide() { return insideGuide(this.frame.points) }
  get calibrated() { return this.calibration.progress }
  get canvas() { return this.capture?.canvas }
  get backend() { return this.demo ? 'Demo' : this.capture?.backend }
  get tracked() { return !!this.input?.tracked && performance.now() / 1000 - this.frame.time < 0.45 }

  constructor(private game: GameEngine, private notify: () => void) {}
  private accept(frame: PoseFrame) {
    this.frame = frame
    this.count++
    if (frame.time - this.previous >= 1) {
      this.fps = Math.round(this.count / (frame.time - this.previous))
      this.count = 0; this.previous = frame.time
    }
    this.input?.ingest(frame)
  }
  start(hand: Hand, demo: boolean, ready: (provider: PoseInputProvider) => void) {
    this.stop()
    this.hand = hand
    this.error = ''
    this.demo = demo
    this.previous = performance.now() / 1000
    this.last = this.previous
    if (demo) {
      this.input = new PoseInputProvider(hand, mockHome)
      this.pilot = new DemoPilot()
      ready(this.input)
      return
    }
    this.calibration = new Calibration()
    this.capture = new PoseCapture({
      progress: value => { this.progress = value },
      frame: ({ frame, ms }, light) => {
        this.light = light
        this.inference = ms
        this.accept(frame)
        if (!this.input && this.calibration.add(frame, light === 'Good')) {
          this.input = new PoseInputProvider(hand, this.calibration.profile())
          this.input.ingest(frame)
          ready(this.input)
        }
      },
      error: text => {
        this.error = text
        if (this.input) { this.input.tracked = false; this.game.pause() }
        this.notify()
      },
    })
    this.timer = window.setInterval(() => {
      if (this.input?.missing(performance.now() / 1000)) this.game.pause()
    }, 150)
    void this.capture.start()
  }
  step(now: number) {
    if (this.demo && this.input && now - this.last >= 0.032) {
      this.last = now
      this.accept(this.pilot.frame(now, this.game.state, this.hand))
      this.game.serve()
    }
  }
  stop() {
    clearInterval(this.timer)
    this.capture?.stop()
    this.capture = this.input = undefined
    this.demo = false
    this.frame = { time: 0, points: [] }
    this.error = ''
    this.progress = { text: '', value: 0 }
    this.count = this.fps = this.inference = 0
  }
}
