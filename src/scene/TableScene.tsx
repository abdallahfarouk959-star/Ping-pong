import { useEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { PerspectiveCamera } from '@react-three/drei/core/PerspectiveCamera.js'
import { Group, MathUtils, PerspectiveCamera as Camera, Vector3 } from 'three'
import type { GameEngine } from '../core/engine'
import type { Preferences } from '../storage/preferences'
import { BallMesh } from './BallMesh'
import { RacketMesh } from './RacketMesh'
import { TableMesh } from './TableMesh'
import { Effects, type Impacts } from './Effects'
import { Studio } from './Studio'
import { disposeTextures } from './textures'

interface Props {
  game: GameEngine
  preferences: Preferences
  impacts: Impacts
  reduced: boolean
  onLoss: () => void
  onRestore: () => void
}
const angles = {
  Classic: [2.06, 3.38, 39], High: [2.72, 3.18, 45], Broadcast: [2.28, 4.24, 32],
}
function World({ game, preferences, impacts, reduced, onLoss, onRestore }: Props) {
  const gl = useThree(state => state.gl)
  const player = useRef<Group>(null!), ai = useRef<Group>(null!), cam = useRef<Camera>(null!)
  const motion = useMemo(() => ({ hero: 1, pose: 1, lift: 0, over: 0, shift: 0, height: 2.06, depth: 3.38, fov: 39 }), [])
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
    const dt = Math.min(raw, 0.05)
    game.advance(dt)
    const s = game.state
    const m = motion
    const aspect = width / height
    const portrait = width <= 720 && height > width || aspect < 0.86
    const blend = reduced ? 1 : 1 - Math.exp(-dt * 6.5)
    const [y, z, fov] = angles[preferences.camera]
    m.hero += (Number(s.demo) - m.hero) * blend
    m.pose += (Number(s.demo && s.phase === 'ready') - m.pose) * blend * (reduced ? 1 : 1.3)
    m.over += (Number(!s.demo && s.phase === 'gameover') - m.over) * blend
    m.lift += (Number(!s.demo && s.phase === 'freeze') - m.lift) * blend
    m.shift += (Number(!s.demo && s.server === 'player' && (s.phase === 'ready' || s.phase === 'toss')) - m.shift) * blend
    m.height += ((portrait ? y + 0.68 : y) - m.height) * blend
    m.depth += ((portrait ? 2.12 + (z - 3.38) * 0.64 : z) - m.depth) * blend
    m.fov += (fov - m.fov) * blend
    const h = m.hero, pose = m.pose
    const camera = cam.current
    const playWidth = portrait ? Math.max(aspect * 0.675, preferences.camera === 'Classic' ? 0.406 : 0.35) : 0.98 / (m.depth - 1.5)
    const playFov = Math.max(m.fov, MathUtils.radToDeg(2 * Math.atan(playWidth / aspect)))
    const heroWidth = portrait ? Math.max(0.386, aspect * 0.57) : height < 625 ? 0.633 : aspect > 1.69 ? 0.526 : aspect > 1.48 ? 0.57 : 0.602
    const heroFov = MathUtils.radToDeg(2 * Math.atan(Math.max(0.287, heroWidth / aspect)))
    camera.fov = MathUtils.lerp(playFov, heroFov, h)
    const kick = reduced ? 0 : impacts.shake
    impacts.shake *= Math.exp(-dt * 21)
    camera.position.set(h * 1.83 + m.over * 0.95 + kick * Math.sin(s.time * 155),
      MathUtils.lerp(m.height, 2.05, h) + m.lift * 0.065 + kick * Math.cos(s.time * 113),
      MathUtils.lerp(m.depth, 3.32, h) + m.over * 0.3 - m.lift * 0.055)
    target.set(0, MathUtils.lerp(0.84, 0.77, h), (portrait ? 0.41 : 0.32) * (1 - h))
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
    player.current.rotation.set(-0.19 - 0.15 * swing + pose * (-0.38 + 0.065 * Math.sin(t)) - (portrait ? 0.46 * (1 - h) : 0) + brush,
      -0.18 + p.tilt + pose * (-0.098 + Math.sin(t * 0.72) * 0.13) - p.position.x * 0.1 * (1 - h), 0.43 + 0.49 * pose + p.tilt * 0.4 - 0.24 * swing, 'YXZ')
    player.current.scale.setScalar(1.15 + 0.25 * h + 0.52 * pose)
    ai.current.position.set(a.position.x - pose * 0.18, a.position.y, a.position.z + 0.07 * Math.sin(a.stroke * Math.PI))
    ai.current.rotation.set(-0.22, 0.2 + a.tilt, -0.59 + a.tilt * 0.5)
    ai.current.scale.setScalar(1.2 + 0.36 * h)
  }, -1)
  return <>
    <PerspectiveCamera ref={cam} makeDefault manual near={0.04} far={26} />
    <hemisphereLight args={['#e9f1ff', '#626a78', 1.56]} />
    <directionalLight position={[-1.8, 4.2, 3]} color="#fffdfa" intensity={2.55} />
    <Studio />
    <TableMesh theme={preferences.theme} />
    <group ref={player}><RacketMesh color={preferences.color} /></group>
    <group ref={ai}><RacketMesh color={preferences.color === 'crimson' ? 'carbon' : 'crimson'} /></group>
    <BallMesh game={game} orange={preferences.ball === 'Orange'} />
    <Effects impacts={impacts} />
  </>
}
export function TableScene(props: Props) {
  return <Canvas className="world" flat dpr={[1, 1.5]} gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
    fallback={<div role="alert">Enable WebGL 2 to play.</div>}>
    <World {...props} />
  </Canvas>
}
