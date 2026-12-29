import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { BufferAttribute, BufferGeometry, DoubleSide, Mesh, MeshBasicMaterial, Vector3 } from 'three'
import { HALF_L, HALF_W, RADIUS, TABLE, clamp } from '../core/constants'
import type { GameEngine } from '../core/engine'
import { ballMap, contactShadow } from './textures'

function ribbon(segments: number) {
  const geometry = new BufferGeometry()
  const index: number[] = [], color: number[] = []
  for (let i = 0; i <= segments; i++) {
    const j = i * 2
    if (i) index.push(j - 2, j, j + 1, j - 2, j + 1, j - 1)
    const a = 0.46 * (1 - i / segments)
    color.push(1, 1, 1, a, 1, 1, 1, a)
  }
  geometry.setAttribute('position', new BufferAttribute(new Float32Array((segments + 1) * 6), 3))
  geometry.setAttribute('color', new BufferAttribute(new Float32Array(color), 4))
  geometry.setIndex(index)
  return geometry
}
export function BallMesh({ game, orange, segments }: { game: GameEngine; orange: boolean; segments: number }) {
  const ball = useRef<Mesh>(null!), trail = useRef<Mesh>(null!)
  const decal = useRef<Mesh<BufferGeometry, MeshBasicMaterial>>(null!)
  const [axis, side, view] = useMemo(() => [new Vector3(), new Vector3(), new Vector3()], [])
  const path = useMemo(() => ribbon(segments), [segments])
  useEffect(() => () => path.dispose(), [path])
  useFrame(({ camera }, delta) => {
    const s = game.view
    const { position: p, velocity: v, spin: w } = s.ball
    const b = ball.current
    const hero = s.demo && s.phase === 'ready'
    b.position.set(p.x, p.y, p.z)
    b.scale.setScalar(hero ? 1.58 : 1.06)
    b.visible = s.phase !== 'gameover' && (s.phase !== 'freeze' || s.elapsed < 0.55)
    axis.set(w.x, w.y, w.z)
    const spin = axis.length()
    if (!s.paused && spin > 0 && (!game.playback || game.playback.playing)) {
      b.rotateOnWorldAxis(axis.normalize(), Math.min(delta, 0.05) * spin * (game.playback?.speed ?? game.pace))
    }
    const d = decal.current
    const h = clamp(p.y - TABLE.top - RADIUS, 0, 0.7)
    d.position.set(p.x, TABLE.top + 0.001, p.z)
    d.visible = b.visible && Math.abs(p.x) <= HALF_W && Math.abs(p.z) <= HALF_L && p.y >= TABLE.top
    const size = (0.073 + h * 0.13) * (hero ? 1.45 : 1)
    const low = clamp(1.9 - camera.position.y, 0, 1)
    d.scale.set(size, size * (1 + 1.4 * low), 1)
    d.material.opacity = 0.98 - h * 0.84
    axis.set(v.x, v.y, v.z)
    const speed = axis.length()
    trail.current.visible = s.phase === 'live' && speed > 8
    if (!trail.current.visible) return
    view.subVectors(camera.position, b.position)
    side.crossVectors(view, axis).normalize()
    const attr = path.attributes.position
    for (let i = 0; i <= segments; i++) {
      const t = i / segments
      const r = RADIUS * (1 - t) * 0.8
      view.copy(b.position).addScaledVector(axis, -t * 0.035)
      attr.setXYZ(i * 2, view.x + side.x * r, view.y + side.y * r, view.z + side.z * r)
      attr.setXYZ(i * 2 + 1, view.x - side.x * r, view.y - side.y * r, view.z - side.z * r)
    }
    attr.needsUpdate = true
  })
  return <>
    <mesh ref={ball}>
      <sphereGeometry args={[RADIUS, 40, 24]} />
      <meshStandardMaterial map={ballMap(orange)} roughness={0.48} emissive={orange ? '#693010' : '#67686a'} emissiveIntensity={0.35} />
    </mesh>
    <mesh ref={decal} rotation-x={-Math.PI / 2}>
      <planeGeometry /><meshBasicMaterial map={contactShadow()} transparent depthWrite={false} />
    </mesh>
    <mesh ref={trail} geometry={path} frustumCulled={false}>
      <meshBasicMaterial color={orange ? '#ff7a1a' : '#fff'} transparent vertexColors side={DoubleSide} depthWrite={false} />
    </mesh>
  </>
}
