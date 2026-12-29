import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import type { Mesh, MeshBasicMaterial, RingGeometry } from 'three'
import { TABLE } from '../core/constants'
import type { SoundEvent } from '../core/types'

export class Impacts {
  bounce = { x: 0, z: 0, age: 1 }
  shake = 0
  hit(e: SoundEvent) {
    if (e.kind === 'table') this.bounce = { x: e.x, z: e.z, age: 0 }
    if (e.kind === 'paddle' && e.speed > 8) this.shake = Math.min(0.018, (e.speed - 8) * 0.004)
  }
  reset() { this.shake = 0; this.bounce.age = 1 }
}
export function Effects({ impacts }: { impacts: Impacts }) {
  const ring = useRef<Mesh<RingGeometry, MeshBasicMaterial>>(null!)
  useFrame((_, delta) => {
    const b = impacts.bounce
    b.age += delta
    const t = b.age / 0.28
    ring.current.visible = t < 1
    if (t >= 1) return
    ring.current.position.set(b.x, TABLE.top + 0.0014, b.z)
    ring.current.scale.setScalar(0.022 + 0.098 * t)
    ring.current.material.opacity = (1 - t) * 0.68
  })
  return <mesh ref={ring} rotation-x={-Math.PI / 2}>
    <ringGeometry args={[0.94, 1, 48]} /><meshBasicMaterial transparent depthWrite={false} />
  </mesh>
}
