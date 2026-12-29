import { useMemo } from 'react'
import { BufferGeometry, DoubleSide, ExtrudeGeometry, Float32BufferAttribute, Shape } from 'three'
import type { Colorway } from '../core/types'
import { badge, band, handle, noise, rubber, wood } from './textures'

function outline(part: 'blade' | 'wood' | 'grip') {
  const s = new Shape()
  if (part === 'grip') {
    s.moveTo(-0.014, -0.078); s.lineTo(0.014, -0.078)
    s.bezierCurveTo(0.011, -0.105, 0.011, -0.135, 0.018, -0.172)
    s.quadraticCurveTo(0, -0.178, -0.018, -0.172)
    s.bezierCurveTo(-0.011, -0.135, -0.011, -0.105, -0.014, -0.078)
  } else {
    s.moveTo(-0.044, -0.064)
    s.bezierCurveTo(-0.101, -0.018, -0.082, 0.083, 0, 0.083)
    s.bezierCurveTo(0.082, 0.083, 0.101, -0.018, 0.044, -0.064)
    if (part === 'wood') {
      s.quadraticCurveTo(0.014, -0.069, 0.013, -0.098)
      s.lineTo(-0.013, -0.098)
      s.quadraticCurveTo(-0.014, -0.069, -0.044, -0.064)
    }
  }
  s.closePath()
  return s
}
function plate(part: 'blade' | 'wood' | 'grip', depth: number, bevel: number) {
  const geo = new ExtrudeGeometry(outline(part), {
    depth, bevelSegments: 3, bevelSize: bevel, bevelThickness: bevel, curveSegments: 32,
  })
  const { position, uv } = geo.attributes
  geo.computeBoundingBox()
  const { min, max } = geo.boundingBox!
  for (let i = 0; i < position.count; i++) {
    uv.setXY(i, (position.getX(i) - min.x) / (max.x - min.x), (position.getY(i) - min.y) / (max.y - min.y))
  }
  return geo
}
function edgeTape() {
  const pts = outline('blade').getPoints(48).slice(0, -1)
  const coords: number[] = [], uv: number[] = [], indices: number[] = []
  pts.forEach((v, i) => {
    for (const k of [0, 1]) {
      coords.push(v.x * 1.012, v.y * 1.012, (k - 0.5) * 0.0108)
      uv.push(i / (pts.length - 1), k)
    }
    const j = i * 2
    if (i) indices.push(j - 2, j, j + 1, j - 2, j + 1, j - 1)
  })
  const geo = new BufferGeometry()
  geo.setAttribute('position', new Float32BufferAttribute(coords, 3))
  geo.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}
export function RacketMesh({ color }: { color: Colorway }) {
  const meshes = useMemo(() => ({
    rubber: plate('blade', 0.0026, 0.00065), wood: plate('wood', 0.005, 0.0003), tape: edgeTape(),
    grip: plate('grip', 0.006, 0.002), ply: plate('grip', 0.00135, 0.0001),
  }), [])
  return <group>
    <mesh geometry={meshes.wood} position-z={-0.0025}><meshStandardMaterial map={wood()} /></mesh>
    <mesh geometry={meshes.tape}><meshStandardMaterial map={band()} side={DoubleSide} roughness={0.8} /></mesh>
    {[-2,-1,0,1,2].map(i => <mesh key={i} geometry={meshes.ply} position-z={i * 0.0015 - 0.00067}>
      <meshStandardMaterial color={i % 2 ? '#7B3D2D' : '#E0C8A8'} />
    </mesh>)}
    {[1, -1].map(side => <group key={side} rotation-y={side === 1 ? 0 : Math.PI}>
      <mesh geometry={meshes.rubber} position-z={0.0028}>
        <meshPhysicalMaterial map={rubber(side === 1 ? color : color === 'crimson' ? 'carbon' : 'crimson')}
          bumpMap={noise()} bumpScale={0.00021} specularIntensity={0.15} roughness={0.58} />
      </mesh>
      <mesh geometry={meshes.grip} position-z={0.0054}>
        <meshStandardMaterial map={handle()} bumpMap={noise()} bumpScale={0.00015} roughness={0.53} />
        <meshStandardMaterial attach="material-0" map={handle()} roughness={0.6} />
        <meshStandardMaterial attach="material-1" color="#7b3928" roughness={0.7} />
      </mesh>
      <group position={[0, -0.143, 0.0136]} rotation-z={Math.PI / 2} scale={[0.02, 0.0067, 0.0008]}>
        <mesh><sphereGeometry args={[1, 32, 10]} /><meshStandardMaterial color="#7C8288" metalness={0.35} roughness={0.36} /></mesh>
        <mesh position-z={1.01}><circleGeometry args={[0.87, 32]} /><meshStandardMaterial map={badge()} roughness={0.38} /></mesh>
      </group>
    </group>)}
  </group>
}
