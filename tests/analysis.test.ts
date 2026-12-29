import test from 'node:test'
import assert from 'node:assert/strict'
import { HALF_L } from '../src/core/constants'
import { ReplayPlayer, ReplayRecorder } from '../src/core/replay'
import { GameEngine, defaultConfig } from '../src/core/engine'
import { PointerInputProvider } from '../src/core/input'
import { analyze, selected, targetFor, zone, type ShotMark } from '../src/core/coach'
import { decodeGhost, encodeGhost, ghostIndex, makeGhost, validGhost } from '../src/core/ghost'

function fixture() {
  const input = new PointerInputProvider()
  const game = new GameEngine(input, () => {})
  game.start(defaultConfig)
  return { game, input, s: game.state }
}
const shots: ShotMark[] = [
  { side: 'player', x: 0, z: -0.64, time: 1.3, speed: 20, point: 1, mark: 'landing' },
  { side: 'ai', x: -0.45, z: 1.15, time: 1.7, speed: 26, point: 1, mark: 'miss' },
  { side: 'player', x: 0.56, z: -0.96, time: 2.1, speed: 33, point: 2, mark: 'winner' },
  { side: 'ai', x: -0.62, z: 1, time: 4, speed: 27, point: 3, mark: 'miss' },
  { side: 'player', x: 0.05, z: 0, time: 5, speed: 21, point: 4, mark: 'error' },
]

test('bounded replay wraps at capacity and scrubs independently of the live score', () => {
  const { s } = fixture(), buffer = new ReplayRecorder(16)
  s.phase = 'live'
  for (let i = 0; i < 1200; i++) {
    s.time = i / 40; s.rally = i; s.ball.position.x = i / 100
    buffer.capture(s)
  }
  assert.equal(buffer.length, 16)
  buffer.seal(s)
  const clip = buffer.last!
  assert.equal(clip.rally, 1199)
  assert.equal(clip.frames.length, 16 * 20)
  assert.ok(clip.frames[0] >= 29.5 && clip.duration <= 0.4)
  const player = new ReplayPlayer(clip, s)
  player.seek(1000)
  assert.ok(Math.abs(player.state.ball.position.x - s.ball.position.x) < 1e-4)
  player.seek(0)
  assert.ok(player.state.ball.position.x < s.ball.position.x)
  player.speed = 0.4; player.advance(0.25)
  assert.equal(player.time, 0.1)
  s.rally = 2; buffer.capture(s); buffer.seal(s)
  assert.equal(buffer.longest?.rally, 1199)
  assert.equal(buffer.last?.rally, 2)
  assert.ok(buffer.bytes <= 16 * 20 * 4 * 3)
  assert.equal(s.rally, 2)
})

test('real point records landings, not a second bounce, and exits replay unchanged', () => {
  const { game, s, input } = fixture()
  s.server = 'ai'; s.hitter = 'ai'
  input.move(1.05, 0, 0)
  for (let i = 0; i < 300 && !s.point; i++) game.advance(1 / 60)
  assert.equal(s.point, 'ai')
  assert.equal(game.shots.shots.length, 1)
  assert.equal(game.shots.shots[0].mark, 'miss')
  assert.ok(game.shots.shots[0].z > 0)
  const original = structuredClone(s)
  game.watch(game.replay.last)
  game.advance(0.4)
  assert.notEqual(game.view, s)
  game.watch()
  assert.deepEqual(game.view, original)
})

test('heatmap zones account for hand, both table halves, thirds and off-table misses', () => {
  assert.deepEqual(zone(-0.2, 0), { side: 'BH', depth: 'Short' })
  assert.deepEqual(zone(-0.15, -HALF_L * 0.5, 'Left'), { side: 'FH', depth: 'Mid' })
  assert.deepEqual(zone(0.5, 1.84), { side: 'FH', depth: 'Deep' })
  assert.equal(shots.filter(s => selected(s, 'Winners')).length, 1)
  assert.equal(shots.filter(s => selected(s, 'Lost Points')).length, 3)
  const summary = analyze(shots, 'Right')
  assert.equal(summary.wins, 1); assert.equal(summary.lost, 3); assert.equal(summary.errors, 1)
  assert.deepEqual(summary.weakness, { side: 'BH', depth: 'Deep' })
  assert.ok(summary.insights[0].includes('2 of 3'))
  const target = targetFor(summary.weakness!, 'Right')
  assert.ok(target.x < 0 && target.depth > 1)
  assert.deepEqual(analyze([], 'Left').insights, [])
})

test('ghost payloads round-trip bounded landing data for Rally and HIIT', () => {
  for (const ghost of [makeGhost(shots, 14)!, makeGhost(shots, 7, { strokes: 17, interval: '45/15', rounds: 4 })!]) {
    const code = encodeGhost(ghost)
    assert.match(code, /^[A-Za-z0-9_-]+$/)
    assert.deepEqual(decodeGhost(code), ghost)
    assert.equal(ghostIndex(ghost, 0), 0)
    assert.ok(ghostIndex(ghost, 1123) < ghost.marks.length)
    for (const bad of [{ v: 2 }, { extra: true }, { marks: Array(33).fill([0,0,1,200]) }, { marks: [[0,1371,30,180]] },
      { marks: [[0,0,-1,300]] }, { rounds: -1 }, { strokes: 99999999 }, { interval: '1/0' }, { rally: null }]) {
      assert.equal(validGhost({ ...ghost, ...bad }), false)
      assert.equal(decodeGhost(btoa(JSON.stringify({ ...ghost, ...bad })).replaceAll('=', '')), undefined)
    }
  }
  assert.equal(makeGhost([], 0), undefined)
})

test('malformed and fuzzed challenge hashes safely fail closed', () => {
  let seed = 513
  for (let i = 0; i < 450; i++) {
    const code = Array.from({ length: i }, () => String.fromCharCode(30 + (seed = seed * 16807 % 2147483647) % 80)).join('')
    assert.equal(decodeGhost(code), undefined)
  }
  for (const invalid of ['A'.repeat(50000), 'e30', '(', '💥', 'bnVsbA', 'W10']) assert.equal(decodeGhost(invalid), undefined)
})
