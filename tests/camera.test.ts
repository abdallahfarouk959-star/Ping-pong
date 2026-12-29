import test from 'node:test'
import assert from 'node:assert/strict'
import { TABLE, HALF_L } from '../src/core/constants'
import { cameraPose, cameras, eyeHeights, headLean, headShift } from '../src/scene/camera'
import { defaults } from '../src/storage/preferences'

test('standing sightlines stay behind the baseline and look over the net', () => {
  assert.deepEqual(TABLE, { width: 1.525, length: 2.74, top: 0.76, net: 0.1525 })
  assert.equal(defaults.camera, 'Classic')
  for (const height of eyeHeights) {
    const p = cameraPose(defaults.motionCamera, height, 16 / 9)
    assert.ok(p.z > HALF_L && p.z <= 2.22 && p.y >= 1.18 && p.y <= 1.381)
    assert.ok(p.aim < 0 && p.aim > -HALF_L && p.fov >= 46 && p.fov <= 52)
    assert.ok(p.y + (p.gaze - p.y) * p.z / (p.z - p.aim) > TABLE.top + TABLE.net)
  }
  assert.equal(headShift(0), 0)
  assert.ok(headShift(-2) === -headShift(2) && headShift(2) <= 0.24)
  assert.ok(headLean(-0.2) < 0 && headLean(0.5) <= 0.035)
})

test('portrait presets widen horizontally, broadcast sees the full length from the side', () => {
  for (const preset of cameras) {
    const phone = cameraPose(preset, 175, 390 / 844)
    assert.ok(phone.fov < 110 && phone.fov > cameraPose(preset, 175, 1.6).fov)
  }
  const side = cameraPose('Broadcast Side', 175, 16 / 9)
  assert.ok(side.x > 3 && side.z < 1)
})
