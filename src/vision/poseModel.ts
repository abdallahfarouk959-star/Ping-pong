import { FilesetResolver, PoseLandmarker } from '@mediapipe/tasks-vision'
import type { Landmark, PoseFrame } from '../core/poseInput'

const modelUrl = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task'
const wasmBase = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0/wasm'
export type Progress = { text: string; value: number }
export type VisionResult = { frame: PoseFrame; ms: number }

async function binary(url: string, expected: number, report: (ratio: number) => void, signal: AbortSignal) {
  const response = await fetch(url, { signal, credentials: 'omit' })
  if (!response.ok) throw new Error('Could not download motion files.')
  if (!response.body) return new Uint8Array(await response.arrayBuffer())
  const reader = response.body.getReader()
  const bytes = new Uint8Array(expected)
  let length = 0, percent = -1
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    if (length + value.length > expected) throw new Error('Unexpected vision file size.')
    bytes.set(value, length)
    length += value.length
    if (Math.floor(100 * length / expected) > percent) {
      percent = Math.floor(100 * length / expected)
      report(length / expected)
    }
  }
  if (length !== expected) throw new Error('Incomplete vision file. Retry the download.')
  return bytes
}

export async function createPoseModel(canvas: OffscreenCanvas | HTMLCanvasElement, progress: (p: Progress) => void, signal: AbortSignal) {
  const worker = typeof document === 'undefined'
  const files = await FilesetResolver.forVisionTasks(wasmBase, worker)
  const modelAssetBuffer = await binary(modelUrl, 5777746, n => progress({ text: 'Pose Lite', value: n * 0.29 }), signal)
  const wasm = await binary(files.wasmBinaryPath, worker ? 13793942 : 13793926,
    n => progress({ text: 'Vision runtime', value: 0.29 + n * 0.69 }), signal)
  const url = URL.createObjectURL(new Blob([wasm], { type: 'application/wasm' }))
  try {
    progress({ text: 'Starting tracker', value: 0.98 })
    // The Emscripten default sends TensorFlow's startup INFO to stderr.
    const scope = self as typeof self & { Module?: { printErr: (line: string) => void } }
    scope.Module ??= { printErr: line => line.startsWith('INFO:') ? console.info(line) : console.error(line) }
    const tracker = await PoseLandmarker.createFromOptions({ ...files, wasmBinaryPath: url }, {
      baseOptions: { modelAssetBuffer, delegate: 'CPU' }, canvas, runningMode: 'VIDEO', numPoses: 1,
      minPoseDetectionConfidence: 0.55, minTrackingConfidence: 0.5, outputSegmentationMasks: false,
    })
    if (signal.aborted) { tracker.close(); signal.throwIfAborted() }
    return tracker
  } finally { URL.revokeObjectURL(url) }
}

// Inference sees the mirrored pixels. Swap anatomical labels back to the user's own hand.
function mirrored(points: Landmark[] = []) {
  for (const i of [11, 13, 15, 23]) {
    if (points[i + 1]) [points[i], points[i + 1]] = [points[i + 1], points[i]]
  }
  return points
}
export function detect(model: PoseLandmarker, image: HTMLCanvasElement | ImageBitmap, timestamp: number): VisionResult {
  const start = performance.now()
  const result = model.detectForVideo(image, timestamp)
  const frame = { time: timestamp / 1000, points: mirrored(result.landmarks[0]), world: mirrored(result.worldLandmarks[0]) }
  result.close()
  return { frame, ms: performance.now() - start }
}
