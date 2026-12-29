import assert from 'node:assert/strict'
import test from 'node:test'
import { autoGraphics, graphicsProfiles } from '../src/scene/quality'
import { FrameTelemetry } from '../src/core/telemetry'

test('Auto is conservative on 8 GB and low-core devices; explicit tiers have bounded budgets', () => {
  assert.equal(autoGraphics(8, 8), 'Performance')
  assert.equal(autoGraphics(16, 4), 'Performance')
  assert.equal(autoGraphics(16, 8), 'Balanced')
  assert.equal(autoGraphics(), 'Balanced')
  const tiers = Object.values(graphicsProfiles)
  assert.deepEqual(tiers.map(t => t.dpr), [1, 1.25, 1.5])
  assert.ok(tiers.every(t => t.ringCap <= 4 && t.trailSegments <= 12))
})

test('telemetry averages real frame intervals and ignores background gaps and invalid samples', () => {
  const stats = new FrameTelemetry()
  for (let i = 0; i < 60; i++) stats.sample(1 / 60)
  assert.ok(Math.abs(stats.fps - 60) < 0.01)
  assert.ok(Math.abs(stats.milliseconds - 1000 / 60) < 0.01)
  for (const delta of [1, Infinity, NaN, 0, -1]) stats.sample(delta)
  assert.ok(Math.abs(stats.fps - 60) < 0.01)
  for (let i = 0; i < 30; i++) stats.sample(1 / 30)
  assert.ok(Math.abs(stats.fps - 30) < 0.01)
})
