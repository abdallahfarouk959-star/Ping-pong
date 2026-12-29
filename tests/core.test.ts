import test from 'node:test'
import assert from 'node:assert/strict'
import { GameEngine, defaultConfig } from '../src/core/engine'
import { PointerInputProvider, touchOffset } from '../src/core/input'
import { BASELINE, STEP } from '../src/core/constants'
import { createBall, integrate, intersect, rebound, vector } from '../src/core/physics'
import type { Sweep } from '../src/core/physics'
import { bounce, crossed, fault, matchWon, serverAt } from '../src/core/rules'
import { Opponent, profiles } from '../src/core/ai'
import type { Difficulty, GameEvent } from '../src/core/types'

function fixture() {
  const input = new PointerInputProvider()
  const events: GameEvent[] = []
  let seed = 7
  const game = new GameEngine(input, e => events.push(e), new Opponent(() => (seed = seed * 16807 % 2147483647) / 2147483647))
  game.start(defaultConfig)
  return { input, game, s: game.state, events }
}

test('service rotates at two, then at one through deuce, win by two', () => {
  assert.deepEqual([0,1,2,3,4].map(n => serverAt(n, 0, 11)), ['player','player','ai','ai','player'])
  for (const length of [7, 11] as const) {
    const { s } = fixture()
    s.config.length = length
    s.score.player = length
    s.score.ai = length - 1
    assert.equal(matchWon(s), false)
    assert.equal(serverAt(length, length - 1, length), 'ai')
    assert.equal(serverAt(length, length, length), 'player')
    s.score.player++
    assert.equal(matchWon(s), true)
  }
})

test('early crossing, wrong-side bounce and double bounce are faults', () => {
  const { s } = fixture()
  s.phase = 'live'
  crossed(s)
  assert.equal(s.point, 'ai')
  s.phase = 'live'
  s.ball.position.z = -0.2
  bounce(s)
  assert.equal(s.score.ai, 2)
  s.phase = 'live'
  s.pending = 'return'
  bounce(s)
  assert.equal(s.point, 'player')
})

test('sweeps at extreme speeds detect top, vertical apron, net and racket', () => {
  const { s } = fixture()
  const hit: Sweep = { t: 1, kind: 'none' }
  intersect(vector(0, 1, 0.4), vector(0, 0.2, 0.7), null, 0, hit)
  assert.equal(hit.kind, 'table')
  intersect(vector(1.3, 0.74, 0.3), vector(0.5, 0.74, 0.3), null, 0, hit)
  assert.equal(hit.kind, 'edge')
  intersect(vector(0, 0.91, 0.4), vector(0, 0.91, -0.55), null, 0, hit)
  assert.equal(hit.kind, 'net')
  intersect(vector(0, 1, 1), vector(0, 1, 2), s.player, 0.1, hit)
  assert.equal(hit.kind, 'paddle')
})

test('net and out-of-bounds reset exactly once and do not deadlock', () => {
  for (const z of [0.025, -1.84]) {
    const { s, game } = fixture()
    s.phase = 'live'
    s.ball.position = vector(0, 0.85, z)
    s.ball.velocity.z = -6
    for (let i = 0; i < 35; i++) game.advance(0.05)
    assert.equal(s.phase, 'ready')
    assert.equal(s.score.ai, 1)
  }
})

test('serves at both extremes and center land legally before interception', () => {
  for (const x of [-0.65, 0, 0.65]) {
    const { s, game, input, events } = fixture()
    input.move(x, 0, 0)
    game.serve()
    for (let i = 0; i < 420 && s.pending !== 'return' && !s.point; i++) game.advance(STEP)
    const bounces = events.flatMap(e => e.kind === 'table' ? [Math.sign(e.z)] : [])
    assert.deepEqual(bounces.slice(0, 2), [1, -1])
    assert.equal(s.pending, 'return', String(s.reason))
  }
})

test('topspin dips and kicks, backspin checks, sidespin curves', () => {
  const balls = [-350, 350].map(spin => {
    const ball = createBall()
    ball.velocity.z = -5
    ball.spin.x = spin
    ball.spin.y = 150
    integrate(ball, 0.05)
    return ball
  })
  assert.ok(balls[0].position.y < balls[1].position.y)
  assert.ok(balls[0].position.x < 0)
  balls.forEach(rebound)
  assert.ok(balls[0].velocity.z < balls[1].velocity.z)
})

test('fixed-step equivalence, background frame clamp, pause and touch offset', () => {
  const results = [60, 120, 144].map(hz => {
    const { game, s } = fixture()
    game.serve()
    for (let i = 0; i < hz * 2; i++) game.advance(1 / hz)
    game.pause()
    const time = s.time
    game.advance(1)
    assert.equal(s.time, time)
    game.resume()
    game.advance(1)
    assert.ok(Math.abs(s.time - time - 0.05) < 1e-7)
    return s.ball
  })
  assert.deepEqual(results[0], results[1])
  assert.deepEqual(results[0], results[2])
  assert.ok(touchOffset(800) > 60 && touchOffset(800) < 100)
})

test('all tiers can finish with bounded hand speeds, multiple rallies and no forced timeout', () => {
  for (const difficulty of Object.keys(profiles) as Difficulty[]) {
    const { game, input } = fixture()
    game.start({ ...defaultConfig, difficulty, length: 7 })
    const s = game.state
    for (let i = 0; i < 240 * 180 && s.phase !== 'gameover'; i++) {
      game.serve()
      if (i % 10 === 0) input.move(s.ball.position.x * 0.65, 0, s.time * 1000)
      game.advance(STEP)
      assert.ok(Math.hypot(s.ai.velocity.x, s.ai.velocity.y) < profiles[difficulty].speed + 1e-5)
      assert.equal(s.player.position.z, BASELINE)
    }
    assert.equal(s.phase, 'gameover')
    assert.ok(s.stats.longest >= 2)
  }
})

test('Rally stays endless with no points, records longest and can be ended', () => {
  const {game, input} = fixture()
  game.start({ ...defaultConfig, mode: 'rally' })
  const s = game.state
  for (let i = 0; i < 60 * 30; i++) {
    game.serve()
    input.move(i < 60 * 25 ? s.ball.position.x : 1, 0, i * 1000 / 60)
    game.advance(1/60)
  }
  assert.equal(s.score.player + s.score.ai, 0)
  assert.ok(s.stats.longest > 5)
  game.finish()
  assert.equal(s.phase, 'gameover')
})

test('preview responds to movement, plays a volley, then settles without scoring', () => {
  const { game, input, events } = fixture()
  game.landing()
  input.move(0.12, 0.1, 1)
  game.preview()
  for (let i = 0; i < 60 * 8; i++) {
    if (i < 60 * 3) game.preview()
    game.advance(1/60)
  }
  assert.ok(events.filter(e => e.kind === 'paddle').length >= 4)
  assert.equal(game.state.phase, 'ready')
  assert.deepEqual(game.state.score, { player: 0, ai: 0 })
})

test('pointer sweeps at contact produce playable topspin, slice and sidespin', () => {
  for (const [x, y] of [[0, 0.16], [0, -0.16], [0.11, 0]]) {
    const { s, game, input } = fixture()
    s.phase = 'live'
    s.hitter = 'ai'
    s.serving = false
    s.pending = 'return'
    s.ball.position = vector(0, 0.94, 1.45)
    s.ball.velocity.z = 9
    input.move(0, 0, 10)
    input.move(x, y, 35)
    input.press(true)
    game.advance(STEP)
    assert.equal(s.hitter, 'player')
    if (x) assert.ok(s.ball.spin.y < -55)
    else assert.equal(Math.sign(s.ball.spin.x), -Math.sign(y))
    if (y > 0) assert.ok(s.speed > 32)
    for (let i = 0; i < 240 && !s.point && s.pending !== 'return'; i++) game.advance(STEP)
    assert.equal(s.pending, 'return', s.reason)
  }
})

test('slow motion triggers only on a winning smash or match finish', () => {
  for (const [score,speed,slow] of [[0,21,0],[0,36,.55],[10,21,.55]]) {
    const {s} = fixture()
    s.phase = 'live'
    s.pending = 'return'
    s.score.player = score
    s.speed = speed
    fault(s,'ai','Missed return')
    assert.equal(s.slow,slow)
  }
})
