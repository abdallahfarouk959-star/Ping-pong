import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import type { Group, Mesh } from 'three'
import type { GameEngine } from '../core/engine'
import { ghostIndex } from '../core/ghost'
import { TABLE } from '../core/constants'

export function GhostTrail({ game }: { game: GameEngine }) {
  const group = useRef<Group>(null!), disc = useRef<Mesh>(null!)
  useFrame(() => {
    const ghost = game.ghost, { time } = game.state
    group.current.visible = !!ghost && !game.playback
    if (!ghost || game.playback) return
    const head = ghostIndex(ghost, time)
    const mark = ghost.marks[head]
    disc.current.position.x += (mark[0] / 1000 - disc.current.position.x) * 0.18
    disc.current.rotation.z = -0.55 + Math.sin(time * mark[2] / 4) * 0.18
    for (let j = 1; j < group.current.children.length; j++) {
      const ring = group.current.children[j]
      ring.visible = ghost.marks.length >= j
      if (!ring.visible) continue
      const [x, z, speed] = ghost.marks[(head - j + 1 + ghost.marks.length) % ghost.marks.length]
      ring.position.set(x / 1000, TABLE.top + 0.003, z / 1000)
      ring.scale.setScalar(0.075 + (j === 1 ? Math.sin(time * speed / 4) * 0.018 : 0))
    }
  })
  return <group ref={group}>
    <mesh ref={disc} position={[0, 1.05, -1.38]}><circleGeometry args={[0.095, 32]} />
      <meshBasicMaterial color="#8bf7e5" opacity={0.25} transparent depthWrite={false} /></mesh>
    {[1,2,3,4].map(i => <mesh key={i} rotation-x={-Math.PI / 2}><ringGeometry args={[0.84, 1, 36]} />
      <meshBasicMaterial color="#75ffda" transparent opacity={0.64 / i} depthWrite={false} /></mesh>)}
  </group>
}
