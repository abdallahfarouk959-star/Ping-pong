import { clamp } from '../core/constants'

export const cameras = ['Classic', 'High', 'Table-Level (Real)', 'Low Skimmer', 'Broadcast Side'] as const
export type CameraPreset = typeof cameras[number]
export const eyeHeights = [160, 175, 190] as const
export type EyeHeight = typeof eyeHeights[number]

export const angles = {
  Classic: { x: 0, y: 2.06, z: 3.38, fov: 39, aim: 0.32, gaze: 0.84 },
  High: { x: 0, y: 2.72, z: 3.18, fov: 45, aim: 0.32, gaze: 0.84 },
  'Table-Level (Real)': { x: 0, y: 1.28, z: 2.2, fov: 51, aim: -0.82, gaze: 0.845 },
  'Low Skimmer': { x: 0, y: 1.025, z: 2.15, fov: 52, aim: -0.94, gaze: 0.88 },
  'Broadcast Side': { x: 3.95, y: 1.78, z: 0.68, fov: 35, aim: 0, gaze: 0.86 },
} satisfies Record<CameraPreset, { x: number; y: number; z: number; fov: number; aim: number; gaze: number }>

export function cameraPose(preset: CameraPreset, height: EyeHeight, aspect: number) {
  const low = preset === 'Table-Level (Real)' || preset === 'Low Skimmer'
  const side = preset === 'Broadcast Side'
  const portrait = aspect < 0.86
  const pose = { ...angles[preset], low, side }
  if (preset === 'Table-Level (Real)') pose.y += (height - 175) / 150
  if (portrait && !low && !side) {
    pose.y += 0.68
    pose.z = 2.12 + (pose.z - 3.38) * 0.64
    pose.aim = 0.41
  }
  if (low && portrait) pose.z += 0.28
  const extent = side ? 0.55 : low ? 0.54 : portrait ? (preset === 'Classic' ? 0.406 : 0.35) : 0.98 / (pose.z - 1.5)
  pose.fov = Math.max(pose.fov, 360 / Math.PI * Math.atan(Math.max(extent / aspect, portrait && !side && !low ? 0.675 : 0)))
  return pose
}

export const headShift = (x: number) => clamp(x * 0.29, -0.24, 0.24)
export const headLean = (y: number) => clamp(y * 0.24, -0.065, 0.035)
