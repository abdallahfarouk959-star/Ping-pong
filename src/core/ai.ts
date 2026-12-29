import { BASELINE, HALF_L, HALF_W, clamp } from './constants'
import { copyBall, createBall, integrate, rebound, surface } from './physics'
import type { BallState, Difficulty, DifficultyProfile, GameState, Shot } from './types'

export const profiles: Record<Difficulty, DifficultyProfile> = {
  Chill:   { delay: 0.26, speed: 1.55, horizon: 0.26, spread: 0.22, spin: 32,  error: 0.16,  pace: 4.2 },
  Club:    { delay: 0.19, speed: 2.3,  horizon: 0.35, spread: 0.36, spin: 88,  error: 0.085, pace: 5.25 },
  Pro:     { delay: 0.12, speed: 3.35, horizon: 0.46, spread: 0.5,  spin: 190, error: 0.04,  pace: 6.7 },
  Nemesis: { delay: 0.07, speed: 4.4,  horizon: 0.55, spread: 0.58, spin: 320, error: 0.015, pace: 8.6 },
}

export interface OpponentController {
  readonly x: number
  readonly y: number
  reset(): void
  react(profile: DifficultyProfile, forgiving: boolean): void
  update(ball: BallState, profile: DifficultyProfile, dt: number): void
  serveAim(state: GameState): number
  shot(state: GameState): Shot
}

export class Opponent implements OpponentController {
  private trial = createBall()
  private next = 0
  private error = 0
  x = 0
  y = 1.02

  constructor(private random: () => number) {}

  serveAim(s: GameState) {
    return (this.random() - 0.5) * profiles[s.config.difficulty].spread
  }

  shot(s: GameState): Shot {
    const profile = profiles[s.config.difficulty]
    const practice = s.config.mode === 'rally'
    const sharp = profile.pace > 6 && !practice
    const playerX = s.player.position.x
    const direction = sharp && Math.abs(playerX) > 0.16 ? -Math.sign(playerX) : this.random() < 0.5 ? -1 : 1
    return {
      x: direction * profile.spread * (0.32 + this.random() * 0.68) * (practice ? 0.6 : 1),
      depth: 0.79 + this.random() * 0.26,
      pace: profile.pace * (0.94 + this.random() * 0.12) + (sharp && s.ball.position.y > 1.12 ? 2 : 0),
      spinX: profile.spin * (this.random() < (sharp ? 0.24 : 0.07) ? -0.58 : 1),
      spinY: (this.random() - 0.5) * profile.spin * 0.6,
    }
  }

  reset() {
    this.x = 0
    this.y = 1.02
    this.next = 0
    this.error = 0
  }

  react(profile: DifficultyProfile, forgiving: boolean) {
    this.next = forgiving ? 0.06 : profile.delay
    const miss = !forgiving && this.random() < profile.error
    this.error = miss ? (this.random() > 0.5 ? -0.19 : 0.19) : (this.random() - 0.5) * 0.062
  }

  update(ball: BallState, profile: DifficultyProfile, dt: number) {
    this.next -= dt
    if (this.next > 0) return
    this.next = 0.037
    copyBall(this.trial, ball)
    const p = this.trial.position
    for (let t = 0; t < profile.horizon && p.z > -BASELINE + 0.02; t += 1 / 120) {
      integrate(this.trial, 1 / 120)
      if (p.y <= surface && Math.abs(p.x) <= HALF_W && Math.abs(p.z) <= HALF_L && this.trial.velocity.y < 0) rebound(this.trial)
    }
    this.x = clamp(p.x + this.error, -1.05, 1.05)
    this.y = clamp(p.y, 0.79, 1.56)
  }
}
