import test from 'node:test'
import assert from 'node:assert/strict'
import { character, stereo } from '../src/audio/soundEngine'
import { Opponent, profiles } from '../src/core/ai'
import { GameEngine, defaultConfig } from '../src/core/engine'
import { PointerInputProvider } from '../src/core/input'
import { playstyles, type Difficulty, type SoundEvent } from '../src/core/types'
import { dailyDrill, localDay, progressAfter } from '../src/storage/progression'

function fixture() {
  let seed = 282
  const opponent = new Opponent(() => (seed = seed * 16807 % 2147483647) / 2147483647)
  const input = new PointerInputProvider()
  const game = new GameEngine(input, () => {}, opponent)
  game.start(defaultConfig)
  return { game, opponent, input }
}

test('style changes actual spin, speed, landing depth and lateral placement on every tier', () => {
  for (const difficulty of Object.keys(profiles) as Difficulty[]) {
    const [all, loop, chop, block] = playstyles.map(style => {
      const { opponent, game } = fixture()
      const s = game.state
      s.config = { ...defaultConfig, style, difficulty }
      s.ball.position.y = 1.17
      s.player.position.x = 0.33
      const shots = Array.from({ length: 200 }, () => opponent.shot(s))
      return shots.reduce((acc, shot) => {
        acc.speed += shot.pace; acc.spin += shot.spinX; acc.depth += shot.depth; acc.x += Math.abs(shot.x)
        if (style === 'Blocker') assert.ok(shot.x < 0)
        return acc
      }, { speed: 0, spin: 0, depth: 0, x: 0 })
    })
    assert.ok(chop.spin < 0 && block.spin < all.spin && all.spin < loop.spin)
    assert.ok(loop.speed > all.speed && block.speed > chop.speed && all.speed > chop.speed)
    assert.ok(chop.depth < all.depth && all.depth < loop.depth && block.x > all.x)
  }
})

test('every playstyle exchanges legal shots over the net', () => {
  for (const style of playstyles) {
    const { game, input } = fixture()
    game.start({ ...defaultConfig, style, mode: 'rally' })
    for (let i = 0; i < 30 * 30; i++) {
      game.serve()
      input.move(game.state.ball.position.x, 0, i * 1000 / 30)
      game.advance(1 / 30)
    }
    assert.ok(game.state.stats.longest >= 4, style + ' ' + game.state.stats.longest)
  }
})

test('daily drill uses local date and badges are idempotent', () => {
  assert.equal(localDay(new Date(2026, 0, 1, 23, 59)), '2026-01-01')
  const days = Array.from({ length: 10 }, (_, i) => localDay(new Date(2026, 11, i + 1)))
  assert.equal(new Set(days.map(day => dailyDrill(day).id)).size, 3)
  const day = days.find(d => dailyDrill(d).id === 'club')!
  const s = fixture().game.state
  s.score.player = 11
  const before = progressAfter({ earned: [], done: [] }, s, undefined, day)
  assert.deepEqual(before.earned, ['first'])
  s.config.style = 'Chopper'
  const after = progressAfter(before, s, undefined, day)
  assert.deepEqual(after.done, [day])
  assert.deepEqual(progressAfter(after, s, undefined, day), after)
})

test('panning follows contact position and brush direction selects different envelopes', () => {
  const e: SoundEvent = { kind: 'paddle', spin: 0, speed: 6, x: 0, z: 0 }
  assert.equal(stereo(0), 0)
  assert.ok(stereo(-0.5) === -stereo(0.5) && stereo(1) <= 1)
  assert.deepEqual([character(e), character({ ...e, speed: 9 }), character({ ...e, brush: 230 }), character({ ...e, brush: -180 })], ['drive', 'smash', 'brush', 'chop'])
})
