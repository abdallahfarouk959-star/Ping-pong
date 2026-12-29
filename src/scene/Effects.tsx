import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import type { Group, Mesh, MeshBasicMaterial, RingGeometry } from 'three'
import { TABLE } from '../core/constants'
import type { SoundEvent } from '../core/types'

export class Impacts {
  readonly rings = Array.from({ length: 4 }, () => ({ x: 0, z: 0, age: 1 }))
  shake = 0
  hit(e: SoundEvent) {
    if (e.kind === 'table') {
      const ring = this.rings.pop()!
      Object.assign(ring, { x: e.x, z: e.z, age: 0 })
      this.rings.unshift(ring)
    }
    if (e.kind === 'paddle' && e.speed > 8) this.shake = Math.min(0.018, (e.speed - 8) * 0.004)
  }
  reset() { this.shake = 0; for (const ring of this.rings) ring.age = 1 }
}
export function Effects({ impacts, cap, segments }: { impacts: Impacts; cap: number; segments: number }) {
  const group = useRef<Group>(null!)
  useFrame((_, delta) => {
    for (const bounce of impacts.rings) bounce.age += delta
    for (let i = 0; i < group.current.children.length; i++) {
      const ring = group.current.children[i] as Mesh<RingGeometry, MeshBasicMaterial>
      const b = impacts.rings[i], t = b.age / 0.28
      ring.visible = t < 1
      if (t >= 1) continue
      ring.position.set(b.x, TABLE.top + 0.0014 + i * 0.0001, b.z)
      ring.scale.setScalar(0.022 + 0.098 * t)
      ring.material.opacity = (1 - t) * 0.68
    }
  })
  return <group ref={group}>{Array.from({ length: cap }, (_, i) => <mesh key={i} rotation-x={-Math.PI / 2}>
    <ringGeometry args={[0.94, 1, segments]} /><meshBasicMaterial transparent depthWrite={false} />
  </mesh>)}</group>
}
