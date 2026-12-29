import { DoubleSide } from 'three'
import { HALF_L, HALF_W, TABLE } from '../core/constants'
import type { Theme } from '../core/types'
import { net, shadow, tabletop, wordmark } from './textures'

type Triple = [number, number, number]
function Bar({ at, size, color = '#171c23', angle = 0 }: { at: Triple; size: Triple; color?: string; angle?: number }) {
  return <mesh position={at} rotation-x={angle}>
    <boxGeometry args={size} />
    <meshStandardMaterial color={color} roughness={0.54} metalness={0.24} />
  </mesh>
}
function Mark({ x, z, angle }: { x: number; z: number; angle: number }) {
  return <mesh position={[x, 0.682, z]} rotation-y={angle}>
    <planeGeometry args={[0.224, 0.046]} /><meshBasicMaterial map={wordmark()} transparent opacity={0.88} />
  </mesh>
}
const { top, length, width } = TABLE
export function TableMesh({ theme, shadowDetail }: { theme: Theme; shadowDetail: number }) {
  return <group>
    <mesh position-y={top} rotation-x={-Math.PI / 2}>
      <planeGeometry args={[width, length]} />
      <meshBasicMaterial map={tabletop(theme)} />
    </mesh>
    <Bar at={[0, top - 0.016, 0]} size={[width, 0.031, length]} color="#202b36" />
    <Bar at={[0, 0.725, 0]} size={[width - 0.014, 0.006, length - 0.014]} color="#07090c" />
    <Bar at={[0, 0.68, 0]} size={[width - 0.036, 0.084, length - 0.036]} color="#10151b" />
    <Bar at={[0, 0.638, 0]} size={[width - 0.037, 0.004, length - 0.037]} color="#2b3035" />
    <mesh position-y={top + TABLE.net / 2}>
      <planeGeometry args={[1.79, TABLE.net]} />
      <meshBasicMaterial map={net()} side={DoubleSide} transparent opacity={0.87} depthWrite={false} />
    </mesh>
    <mesh position-y={top + TABLE.net - 0.007}>
      <boxGeometry args={[1.8, 0.014, 0.005]} />
      <meshStandardMaterial color="#edf2f6" roughness={0.58} emissive="#a9baca" emissiveIntensity={0.25} />
    </mesh>
    <Bar at={[0, top + 0.005, 0]} size={[1.78, 0.007, 0.004]} color="#090a0b" />
    {shadowDetail > 0 && <mesh position={[0, top + 0.0004, 0]} rotation-x={-Math.PI / 2}>
      <planeGeometry args={[2.3, 0.17]} /><meshBasicMaterial map={shadow()} transparent opacity={0.65} depthWrite={false} />
    </mesh>}
    {[-1, 1].map(i => <group key={i}>
      <Bar at={[i * 0.9, top + 0.072, 0]} size={[0.024, 0.189, 0.031]} />
      <Bar at={[i * 0.9, top + 0.145, 0]} size={[0.025, 0.012, 0.033]} color="#D80810" />
      <Bar at={[i * 0.823, 0.755, 0]} size={[0.185, 0.028, 0.069]} color="#21262e" />
      <Bar at={[i * 0.784, 0.682, 0]} size={[0.033, 0.143, 0.056]} />
      <Bar at={[i * 0.747, 0.608, 0]} size={[0.108, 0.02, 0.056]} color="#30353c" />
      <Bar at={[i * 0.714, 0.58, 0]} size={[0.016, 0.087, 0.016]} color="#adb3b9" />
      <Bar at={[i * 0.714, 0.546, 0]} size={[0.058, 0.017, 0.035]} />
      <Mark x={i * 0.26} z={i * (HALF_L - 0.017)} angle={i > 0 ? 0 : Math.PI} />
      <Bar at={[0, 0.25, i * 0.91]} size={[1.18, 0.049, 0.043]} />
      {[-1,1].map(j => <group key={j}>
        <Mark x={i * (HALF_W - 0.017)} z={j * 1.1} angle={i * Math.PI / 2} />
        <Bar at={[i * 0.59, 0.34, j * 0.91]} size={[0.068, 0.62, 0.068]} color="#1e252e" />
        <Bar at={[i * 0.59, 0.434, j * 0.7]} size={[0.042, 0.57, 0.042]} angle={-j * 0.82} />
        <Bar at={[i * 0.59, 0.055, j * 0.91]} size={[0.074, 0.072, 0.074]} color="#08090a" />
        <Bar at={[i * 0.59, 0.014, j * 0.91]} size={[0.094, 0.028, 0.094]} color="#111417" />
      </group>)}
    </group>)}
  </group>
}
