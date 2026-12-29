import test from 'node:test'
import assert from 'node:assert/strict'
import { GameEngine, defaultConfig } from '../src/core/engine'
import { STEP } from '../src/core/constants'
import { OneEuroFilter, LandmarkFilter } from '../src/core/filters'
import { Calibration, insideGuide, PoseInputProvider } from '../src/core/poseInput'
import { vector } from '../src/core/physics'
import type { InputSample, Swing } from '../src/core/types'
import { WorkoutSession, defaultPlan, drills, intervals } from '../src/core/workout'
import { activity } from '../src/storage/workoutLog'
import { lighting } from '../src/vision/lighting'
import { DemoPilot, mockHome, mockPose, mockPoseStream } from '../src/vision/mockPoseStream'

test('One Euro suppresses stationary noise and follows a fast reach in 2D and 3D', () => {
  const filter = new OneEuroFilter(), points = new LandmarkFilter()
  const idle = Array.from({ length: 60 }, (_, i) => filter.filter(i % 2 ? 0.005 : -0.005, i / 30))
  assert.ok(Math.max(...idle.slice(25).map(Math.abs)) < 0.0014)
  assert.ok(filter.filter(0.4, 2) > 0.32)
  assert.equal(points.filter({ x: 1, y: 2 }, 1).z, 0)
  assert.ok(points.filter({ x: 1, y: 2, z: 0.7 }, 1.033).z > 0.45)
  assert.equal(filter.filter(0, 3), 0)
})

test('calibration requires 5 continuous lit seconds and normalizes distance and handedness', () => {
  const positions: number[] = []
  for (const width of [0.12, 0.17, 0.25]) {
    const c = new Calibration()
    for (const f of mockPoseStream(6, () => ({ width }))) c.add(f, f.time >= 1)
    assert.ok(c.progress < 1)
    assert.ok(c.add(mockPose(6, { width }), true))
    const provider = new PoseInputProvider('Left', c.profile())
    for (const f of mockPoseStream(1, () => ({ width, x: 0.24, reach: -0.22, hand: 'Left' }))) provider.ingest(f)
    assert.equal(provider.stroke, 'Forehand')
    positions.push(provider.sample.x)
    assert.ok(Math.abs(provider.body.x - 0.24) < 0.004)
  }
  assert.ok(Math.max(...positions) - Math.min(...positions) < 0.003)
  assert.ok(!insideGuide([]))
})

test('30 Hz idle jitter cannot swing or cover a wide corner without a shuffle', () => {
  const p = new PoseInputProvider('Right', mockHome)
  p.forgiveness = 0
  for (const f of mockPoseStream(2, () => ({ reach: 0.84 }))) assert.equal(p.ingest(f), undefined)
  assert.ok(p.read().x < 0.32)
  for (let i = 60; i < 100; i++) p.ingest(mockPose(i / 30, { reach: 0.38, x: 0.43 }))
  assert.ok(p.read().x > 0.7)
  p.ingest(mockPose(3.4, { missing: true }))
  assert.ok(!p.tracked && !p.missing(4.4) && p.missing(6))
  assert.equal(p.ingest(mockPose(6.01)), undefined)
})

test('30 Hz swings map forehand lift, backhand chop, sweep and world depth', () => {
  for (const [reach, up, across, expected] of [[0.25, 1, 0, 'Topspin'], [-0.24, -1, 0, 'Slice'], [0.12, 0, 1, 'Sidespin'], [0.18, 0, 0, 'Flat']] as const) {
    const p = new PoseInputProvider('Right', mockHome)
    const swings = new Map<number, Swing>()
    for (const f of mockPoseStream(1, t => ({ reach: reach + across * Math.min(0.3, Math.max(0, t - 0.5) * 2.7), lift: up * Math.min(0.3, Math.max(0, t - 0.5) * 2.7) }))) {
      if (expected === 'Flat') {
        f.world = f.points.map(v => ({ ...v }))
        f.world[16].z = -Math.min(0.35, Math.max(0, f.time - 0.5) * 3)
      }
      const hit = p.ingest(f)
      if (hit) swings.set(hit.id, hit)
    }
    const shot = [...swings.values()][0]
    assert.equal(swings.size, 1)
    assert.equal(shot.spin, expected)
    assert.equal(shot.stroke, reach < 0 ? 'Backhand' : 'Forehand')
    assert.ok(shot.speed > 1.4)
  }
})

test('lighting histogram distinguishes darkness, glare, backlight and clear frames', () => {
  const pixels = new Uint8ClampedArray(64 * 48 * 4)
  for (const [luma, expected] of [[14, 'Too dark'], [128, 'Good'], [255, 'Too bright']] as const) assert.equal(lighting(pixels.fill(luma), 64), expected)
  for (let y = 0; y < 48; y++) pixels.fill(36, (y * 64 + 17) * 4, (y * 64 + 47) * 4)
  assert.equal(lighting(pixels, 64), 'Backlit')
})

test('motion allows early and late swings but rejects stale or missing gestures and wide misses', () => {
  for (const [offset, x, hit] of [[-0.09, 0, true], [0.038, 0, true], [-0.18, 0, false], [0.083, 0, false], [0, 0.7, false], [5, 0, false]] as const) {
    const hand: InputSample = { x, y: 0, vx: 0, vy: 0, pressed: false }
    const game = new GameEngine({ read: () => hand }, () => {})
    game.start({ ...defaultConfig, input: 'motion', pace: 1 })
    const s = game.state
    s.phase = 'live'; s.hitter = 'ai'; s.pending = 'return'; s.serving = false
    s.ball.position = vector(0, 1.12, 0.5); s.ball.velocity = vector(0, 0.5, 4.6)
    for (let i = 0; i < 90 && s.phase === 'live' && s.hitter === 'ai'; i++) {
      if (i === Math.round((0.224 + offset) * 240)) hand.swing = { id: 1, stroke: 'Forehand', spin: 'Topspin', vx: 0, vy: 2, speed: 2.3 }
      game.advance(STEP)
    }
    assert.equal(String(s.hitter) === 'player', hit, 'offset ' + offset + ', x ' + x)
    if (hit) assert.ok(s.ball.spin.x < -120)
  }
})

test('workout intervals are real seconds, finish once, log activity by local day, and exclude rest', () => {
  for (const interval of intervals) {
    const w = new WorkoutSession({ ...defaultPlan, interval, mode: 'HIIT Drills', rounds: 3 })
    const phases: string[] = []
    for (let i = 0; i < 30 * (w.work * 3 + w.rest * 2 + 1); i++) {
      const change = w.advance(1 / 30)
      if (change) phases.push(change)
    }
    assert.deepEqual(phases, ['rest', 'work', 'rest', 'work', 'complete'])
    assert.ok(Math.abs(w.stats.active - w.work * 3) < 0.001)
    const now = new Date(2026, 11, 29, 0, 1)
    const bars = activity([{ ...w.stats, mode: w.plan.mode, at: now.getTime() - 120000 }], now)
    assert.ok(bars[5].seconds > 0 && bars[6].seconds === 0)
  }
})

test('machine drills, alternating HIIT corners and cardio progression have distinct targets', () => {
  const profiles = drills.map(drill => {
    const w = new WorkoutSession({ ...defaultPlan, mode: 'Ball Machine', drill }, () => 0.3)
    return [w.feed(), w.feed()]
  })
  assert.ok(profiles[0][0].x > 0 && profiles[1][0].x < 0)
  assert.equal(profiles[2][0].x, -profiles[2][1].x)
  assert.ok(profiles[3][0].spinX * profiles[3][1].spinX < 0 && profiles[4][0].spinY !== 0)
  const h = new WorkoutSession({ ...defaultPlan, mode: 'HIIT Drills' })
  const a = h.feed(), b = h.feed()
  assert.ok(a.x === -b.x && a.depth !== b.depth)
  const cardio = new WorkoutSession(defaultPlan)
  assert.ok(cardio.feed().pace < cardio.feed().pace)
})

test('30 FPS demo feeds the real motion engine, moves both directions and rallies at 0.72×', () => {
  const p = new PoseInputProvider('Right', mockHome), demo = new DemoPilot()
  const w = new WorkoutSession(defaultPlan)
  const game = new GameEngine(p, () => {})
  game.start({ ...defaultConfig, input: 'motion', mode: 'rally' }, false, w)
  for (let i = 0; i < 900; i++) {
    p.ingest(demo.frame(i / 30, game.state, 'Right'))
    game.advance(1 / 30)
  }
  assert.ok(Math.abs(game.state.time - 21.6) < 0.005)
  assert.ok(w.stats.longest > 6 && w.stats.strokes > 7 && w.stats.peak > 3 && w.stats.distance > 1, JSON.stringify(w.stats))
  assert.ok(w.stats.forehands && w.stats.backhands)
})
