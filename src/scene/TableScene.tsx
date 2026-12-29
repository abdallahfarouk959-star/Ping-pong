import { useEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { PerspectiveCamera } from '@react-three/drei/core/PerspectiveCamera.js'
import { Group, MathUtils, PerspectiveCamera as Camera, Vector3 } from 'three'
import type { GameEngine } from '../core/engine'
import type { Preferences } from '../storage/preferences'
import { cameraPose, headLean, headShift } from './camera'
import { BallMesh } from './BallMesh'
import { RacketMesh } from './RacketMesh'
import { TableMesh } from './TableMesh'
import { Effects, type Impacts } from './Effects'
import { GhostTrail } from './GhostTrail'
import { Arenas } from './Arenas'
import { disposeTextures } from './textures'

import type { MotionSession } from '../vision/motionSession'
import type { FrameTelemetry } from '../core/telemetry'
import { resolveGraphics } from './quality'

interface Props {
  telemetry: FrameTelemetry
  motionSession: MotionSession
  game: GameEngine
  preferences: Preferences
  impacts: Impacts
  reduced: boolean
  onLoss: () => void
  onRestore: () => void
}
function World({ game, motionSession, preferences, impacts, reduced, onLoss, onRestore, telemetry }: Props) {
  const quality = resolveGraphics(preferences.graphics)
  const gl = useThree(state => state.gl)
  const aspectRatio = useThree(state => state.size.width / state.size.height)
  const rig = useMemo(() => cameraPose(preferences.camera, preferences.eyeHeight, aspectRatio),
    [preferences.camera, preferences.eyeHeight, aspectRatio])
  const player = useRef<Group>(null!), ai = useRef<Group>(null!), cam = useRef<Camera>(null!)
  const motion = useMemo(() => ({ hero: 1, pose: 1, lift: 0, over: 0, shift: 0, height: 2.06, depth: 3.38, fov: 39, lateral: 0, aim: 0.32, gaze: 0.84, lean: 0, offset: 0 }), [])
  const target = useMemo(() => new Vector3(), [])
  useEffect(() => {
    const canvas = gl.domElement
    const lost = (event: Event) => { event.preventDefault(); onLoss() }
    canvas.addEventListener('webglcontextlost', lost)
    canvas.addEventListener('webglcontextrestored', onRestore)
    return () => {
      canvas.removeEventListener('webglcontextlost', lost)
      canvas.removeEventListener('webglcontextrestored', onRestore)
    }
  }, [gl, onLoss, onRestore])
  useEffect(() => disposeTextures, [])
  useFrame(({ size: { width, height } }, raw) => {
    telemetry.sample(raw)
    const dt = Math.min(raw, 0.05)
    motionSession.step(performance.now() / 1000)
    game.advance(dt)
    const s = game.view
    const m = motion
    const aspect = width / height
    const portrait = width <= 720 && height > width || aspect < 0.86
    const blend = reduced ? 1 : 1 - Math.exp(-dt * 6.5)
    const follow = rig.low && !reduced && !s.demo
    const parallax = 1 - Math.exp(-dt * 4.6)
    m.hero += (Number(s.demo) - m.hero) * blend
    m.pose += (Number(s.demo && s.phase === 'ready') - m.pose) * blend * (reduced ? 1 : 1.3)
    m.over += (Number(!s.demo && s.phase === 'gameover') - m.over) * blend
    m.lift += (Number(!s.demo && s.phase === 'freeze') - m.lift) * blend
    m.shift += (Number(!s.demo && s.server === 'player' && (s.phase === 'ready' || s.phase === 'toss')) - m.shift) * blend
    m.lean += ((follow ? headLean(game.body?.y ?? s.player.position.y - 1.025) : 0) - m.lean) * parallax
    m.offset += ((follow ? headShift(game.body?.x ?? s.player.position.x) : 0) - m.offset) * parallax
    m.lateral += (rig.x - m.lateral) * blend
    m.height += (rig.y - m.height) * blend
    m.depth += (rig.z - m.depth) * blend
    m.aim += (rig.aim - m.aim) * blend
    m.gaze += (rig.gaze - m.gaze) * blend
    m.fov += (rig.fov - m.fov) * blend
    const h = m.hero, pose = m.pose
    const camera = cam.current
    const heroWidth = portrait ? Math.max(0.386, aspect * 0.57) : height < 625 ? 0.633 : aspect > 1.69 ? 0.526 : aspect > 1.48 ? 0.57 : 0.602
    const heroFov = MathUtils.radToDeg(2 * Math.atan(Math.max(0.287, heroWidth / aspect)))
    camera.fov = MathUtils.lerp(m.fov, heroFov, h)
    const kick = reduced ? 0 : impacts.shake
    impacts.shake *= Math.exp(-dt * 21)
    camera.position.set(MathUtils.lerp(m.lateral + m.offset, 1.83, h) + m.over * 0.95 + kick * Math.sin(s.time * 155),
      MathUtils.lerp(m.height + m.lean, 2.05, h) + m.lift * 0.065 + kick * Math.cos(s.time * 113),
      MathUtils.lerp(m.depth, 3.32, h) + m.over * 0.3 - m.lift * 0.055)
    target.set(m.offset * 0.38 * (1 - h), MathUtils.lerp(m.gaze, 0.77, h), m.aim * (1 - h))
    camera.lookAt(target)
    const center = portrait ? 0.556 : 0.766
    const baseline = portrait ? 0.346 : 0.488
    camera.setViewOffset(width, height, -width * h * (center - 0.5), height * MathUtils.lerp(0.035, 0.5 - baseline, h), width, height)
    const t = reduced ? 0 : s.time
    const p = s.player, a = s.ai
    const swing = Math.sin(p.stroke * Math.PI)
    player.current.position.set(p.position.x + 0.68 * pose + 0.11 * m.shift,
      p.position.y - m.shift * 0.085 + (0.224 + 0.012 * Math.sin(t * 1.8)) * pose,
      p.position.z + 0.205 * pose - 0.064 * swing)
    const brush = MathUtils.clamp(p.velocity.y * 0.042, -0.18, 0.18) * (1 - h)
    player.current.rotation.set(-0.19 - 0.15 * swing + pose * (-0.38 + 0.065 * Math.sin(t)) - (portrait && !rig.low ? 0.46 * (1 - h) : 0) + brush,
      -0.18 + p.tilt + pose * (-0.098 + Math.sin(t * 0.72) * 0.13) - p.position.x * 0.1 * (1 - h), 0.43 + 0.49 * pose + p.tilt * 0.4 - 0.24 * swing, 'YXZ')
    player.current.scale.setScalar(MathUtils.lerp(rig.low ? 1 : 1.15, 1.4, h) + 0.52 * pose)
    ai.current.position.set(a.position.x - pose * 0.18, a.position.y, a.position.z + 0.07 * Math.sin(a.stroke * Math.PI))
    ai.current.rotation.set(-0.22, 0.2 + a.tilt, -0.59 + a.tilt * 0.5)
    ai.current.scale.setScalar(1.2 + 0.36 * h)
  }, -1)
  return <>
    <PerspectiveCamera ref={cam} makeDefault manual near={0.04} far={26} />
    <hemisphereLight args={['#e9f1ff', '#626a78', 1.56]} />
    <directionalLight position={[-1.8, 4.2, 3]} color={preferences.arena === 'Training Hall' ? '#ffebd3' : preferences.arena === 'Night Rooftop' ? '#dce6ff' : '#fffdfa'} intensity={2.55} />
    <Arenas arena={preferences.arena} shadowDetail={quality.shadowDetail} />
    <TableMesh theme={preferences.theme} shadowDetail={quality.shadowDetail} />
    <group ref={player}><RacketMesh color={preferences.color} /></group>
    <group ref={ai}><RacketMesh color={preferences.color === 'crimson' ? 'carbon' : 'crimson'} /></group>
    <BallMesh game={game} orange={preferences.ball === 'Orange'} segments={quality.trailSegments} />
    {game.ghost && <GhostTrail game={game} />}
    {!game.playback && <Effects impacts={impacts} cap={reduced ? 1 : quality.ringCap} segments={quality.ringSegments} />}
  </>
}
export function TableScene(props: Props) {
  const quality = resolveGraphics(props.preferences.graphics)
  return <Canvas className="world" flat dpr={[1, quality.dpr]} gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
    fallback={<div role="alert">Enable WebGL 2 to play.</div>}>
    <World {...props} />
  </Canvas>
}
