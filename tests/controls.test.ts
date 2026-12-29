import assert from 'node:assert/strict'
import test from 'node:test'
import { relativePaddle } from '../src/core/mouseCapture'
import { Grip, PhoneInputProvider } from '../src/core/phoneInput'
import { PoseInputProvider, spinFromVelocity } from '../src/core/poseInput'
import { defaultPlan, WorkoutSession } from '../src/core/workout'
import { mockHome, mockPose } from '../src/vision/mockPoseStream'
import { defaultConfig, GameEngine } from '../src/core/engine'
import { SwingWindow, vector } from '../src/core/physics'

test('relative mouse movement stays clamped at every edge and reverses immediately', () => {
  const edge = relativePaddle(0, 0, 100000, -100000, 1280, 720, 1)
  assert.deepEqual(edge, { x: 1.1, y: 0.44 })
  const back = relativePaddle(edge.x, edge.y, -12, 12, 1280, 720, 1)
  assert.ok(back.x < edge.x && back.y < edge.y)
  assert.deepEqual(relativePaddle(0, 0, -100000, 100000, 390, 844, 1.8), { x: -1.1, y: -0.23 })
})

test('phone requires forward intent and rejects backswing and follow-through inside 300 ms', () => {
  const grip = new Grip(), p = new PhoneInputProvider()
  const packet = (time: number, z: number) => grip.packet({ acc: [0,12,z], gyro: null, roll: 0, pitch: 0 }, time)
  p.sensor(packet(0, 10)); assert.equal(p.read(0).swing, undefined)
  p.sensor(packet(50, -10)); const first = p.read(0).swing?.id
  const initial = { ...p.read(0).swing }
  assert.ok(first)
  p.sensor(packet(100, 10)); p.sensor(packet(200, -10))
  assert.equal(p.read(0).swing?.id, first)
  assert.deepEqual(p.read(0).swing, initial)
  p.sensor(packet(320, 10)); p.sensor(packet(380, -10))
  assert.notEqual(p.read(0).swing?.id, first)
})

test('phone assist follows incoming X without tilt drift and manual tilt remains available', () => {
  const grip = new Grip(), p = new PhoneInputProvider()
  p.sensor(grip.packet({ acc: [0,0,0], gyro: null, roll: -38, pitch: 65 }, 1))
  for (let i = 0; i < 90; i++) { p.guide(0.65, true, 1 / 60); p.read(1 / 60) }
  assert.ok(p.read(0).x > 0.64)
  grip.assist = false
  p.sensor(grip.packet({ acc: [0,0,0], gyro: null, roll: -38, pitch: 65 }, 1000))
  assert.ok(p.read(0.2).x < -0.7)
})

test('phone deadzone suppresses neutral drift and inversion changes lateral axes only', () => {
  const grip = new Grip()
  grip.calibrate({ acc: [0,0,0], gyro: null, roll: 12, pitch: 70 })
  const data = { acc: [3,2,-8] as [number, number, number], gyro: null, roll: 15, pitch: 68 }
  assert.equal(grip.packet(data, 0).roll, 0)
  grip.invert = true
  const packet = grip.packet({ ...data, roll: 32 }, 1)
  assert.equal(packet.roll, -16); assert.deepEqual(packet.acc, [-3,2,-8])
})

test('motion mirrored screen X follows the player, up is topspin, and edge wrists remain tracked', () => {
  const p = new PoseInputProvider('Right', mockHome)
  p.ingest(mockPose(0, { jitter: 0 }))
  p.ingest(mockPose(1, { x: 0.2, reach: 0.5, lift: 0.2, jitter: 0 }))
  assert.ok(p.sample.x > 0.5)
  assert.equal(p.stroke, 'Forehand')
  assert.equal(spinFromVelocity(0, 2), 'Topspin'); assert.equal(spinFromVelocity(0, -2), 'Slice')
  const frame = mockPose(1.1, { jitter: 0 }); frame.points[16].x = 1.01
  p.ingest(frame); assert.ok(p.tracked)
  const x = p.sample.x
  p.ingest(mockPose(1.09, { x: -0.6 })); assert.equal(p.sample.x, x)
})

test('motion forgiveness widens contact without allowing remote corner hits', () => {
  const swing = { id: 2, stroke: 'Forehand', spin: 'Flat', speed: 2, vx: 0, vy: 0 } as const
  for (const [offset, assist, expected] of [[0.22, 0, false], [0.22, 0.8, true], [0.7, 1, false]] as const) {
    const window = new SwingWindow()
    window.sample({ x: 0, y: 0, vx: 0, vy: 0, pressed: false, swing }, 0)
    window.cross()
    assert.equal(!!window.contact(vector(offset, 1.025, 0), vector(0, 1.025, 0), 0.01, assist), expected)
  }
})

test('HIIT carries elapsed time across phase boundaries and ignores nonfinite deltas', () => {
  const w = new WorkoutSession({ ...defaultPlan, mode: 'HIIT Drills', rounds: 3 })
  assert.equal(w.advance(46), 'work'); assert.equal(w.remaining, 29); assert.equal(w.stats.active, 31)
  w.advance(Infinity); assert.equal(w.remaining, 29)
  assert.equal(w.advance(1000), 'complete'); assert.equal(w.stats.active, 90)
})

test('Cardio Rally automatically feeds again after repeated misses and pauses its clock', () => {
  const w = new WorkoutSession(defaultPlan)
  const game = new GameEngine({ read: () => ({ x: -1, y: 0, vx: 0, vy: 0, pressed: false }) }, () => {})
  game.start({ ...defaultConfig, mode: 'rally', input: 'motion' }, false, w)
  let feeds = 0, previous = game.state.phase
  for (let i = 0; i < 60 * 30; i++) {
    game.advance(1 / 30)
    if (game.state.phase === 'live' && previous === 'ready') feeds++
    previous = game.state.phase
  }
  assert.ok(feeds > 12, 'feeds: ' + feeds)
  game.pause(); const active = w.stats.active
  game.advance(1); assert.equal(w.stats.active, active)
  game.resume(); game.advance(0.03); assert.ok(w.stats.active > active)
})
