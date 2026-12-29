import assert from 'node:assert/strict'
import test from 'node:test'
import { Grip, PhoneInputProvider, angleDelta, hybridX, type PhoneSensors } from '../src/core/phoneInput'
import { controllerPacket, decode, fromRole, pairingCode, sensorPacket, validCode } from '../src/net/controllerProtocol'
import { controllerLink, serverUrl } from '../src/net/endpoint'

const base: PhoneSensors = { acc: [0, 9.8, 0], gyro: null, roll: 8, pitch: 80 }

test('controller packets validate strict bounds, exact shapes, finite values and message direction', () => {
  const grip = new Grip(), packet = grip.packet(base, 0)
  assert.ok(sensorPacket(decode(JSON.stringify(packet))))
  assert.equal(fromRole(packet, 'phone'), true)
  assert.equal(fromRole(packet, 'host'), false)
  assert.ok(controllerPacket({ type: 'impact' }))
  for (const bad of [{ n: -1 }, { time: Infinity }, { gyro: [0,1] }, { extra: 0 }, { acc: [null,0,0] }, { roll: 250 },
    { gyro: [NaN,1,0] }, { sensitivity: 10 }, { hand: 'Other' }, { acc: [0,0,151] }]) assert.ok(!controllerPacket({ ...packet, ...bad }))
  assert.ok(!controllerPacket({ type: 'trigger', n: 1 }))
  assert.ok(!controllerPacket({ type: 'signal', description: { type: 'offer', sdp: '1'.repeat(20000) } }))
  assert.equal(decode('broken'), undefined)
  assert.ok(validCode(pairingCode()))
})

test('grip calibration removes gravity and unwraps tilt across the device angle boundary', () => {
  const grip = new Grip()
  grip.deadzone = 0
  grip.calibrate(base)
  assert.equal(angleDelta(-178, 178), 4)
  assert.equal(angleDelta(178, -178), -4)
  assert.deepEqual(grip.packet(base, 0).acc, [0, 0, 0])
  const packet = grip.packet({ ...base, roll: -12, pitch: 68 }, 100)
  assert.equal(packet.roll, -20)
  assert.equal(packet.pitch, -12)
})

test('accelerometer-only fallback, gyro brush and trigger map into physical swing samples', () => {
  const grip = new Grip(), p = new PhoneInputProvider()
  grip.calibrate(base)
  p.sensor(grip.packet(base, 1))
  assert.equal(p.read(1 / 30).swing, undefined)
  const up = grip.packet({ ...base, acc: [0, 21, -9] }, 50)
  assert.equal(p.sensor(up), true)
  assert.equal(p.sensor(up), false)
  assert.equal(p.read(0.01).swing?.spin, 'Topspin')
  p.sensor(grip.packet(base, 250))
  p.sensor(grip.packet({ ...base, acc: [0,9.8,-9], gyro: [-320,0,0] }, 420))
  assert.equal(p.read(0.01).swing?.spin, 'Slice')
  p.trigger()
  assert.equal(p.read(0.02).swing?.spin, 'Flat')
  assert.equal(p.read(0.21).swing, undefined)
})

test('hybrid limits racket reach and combines body movement without changing spin', () => {
  const p = new PhoneInputProvider(), grip = new Grip()
  p.footwork = { body: { x: -0.54, y: 0 }, read: () => p.read(0) }
  p.sensor(grip.packet({ ...base, acc: [14,0,0], roll: 38 }, 123))
  assert.ok(Math.abs(p.read(0.4).x + 0.22) < 0.001)
  assert.equal(hybridX(0.83), 0.83)
  assert.equal(hybridX(0.83, 0), 0.32)
  p.sensor(grip.packet({ ...base, acc: [0,0,0] }, 500))
  p.sensor(grip.packet({ ...base, acc: [15,0,-9] }, 600))
  assert.equal(p.read(0.002).swing?.spin, 'Sidespin')
})

test('pairing URL preserves deployment path and secure relay configuration', () => {
  const page = 'https://studio.example/app/'
  assert.equal(serverUrl('/ws', page), 'wss://studio.example/ws')
  assert.equal(serverUrl('ws://localhost:8787', page), '')
  assert.equal(controllerLink('ABC234', serverUrl('/ws', page), page), page + '#controller=ABC234')
  const link = new URL(controllerLink('ABC234', 'wss://relay.example/', page))
  assert.equal(link.searchParams.get('relay'), 'wss://relay.example/')
  assert.equal(link.hash, '#controller=ABC234')
})
