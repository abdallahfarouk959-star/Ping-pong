import { createPoseModel, detect, type Progress, type VisionResult } from './poseModel'
import type { PoseLandmarker } from '@mediapipe/tasks-vision'

type Request = { type: 'frame'; image: ImageBitmap; time: number } | { type: 'stop' }
export type Response = { type: 'progress'; data: Progress } | { type: 'ready' | 'unsupported' | 'error' } | { type: 'pose'; data: VisionResult }
const send = (message: Response) => self.postMessage(message)
const cancel = new AbortController()
let model: PoseLandmarker | undefined
async function init() {
  try {
    const canvas = new OffscreenCanvas(320, 240)
    if (!canvas.getContext('webgl2')) { send({ type: 'unsupported' }); return }
    model = await createPoseModel(canvas, data => send({ type: 'progress', data }), cancel.signal)
    send({ type: 'ready' })
  } catch { send({ type: 'error' }) }
}
self.onmessage = ({ data }: MessageEvent<Request>) => {
  if (data.type === 'stop') {
    cancel.abort()
    model?.close()
    self.close()
    return
  }
  try {
    if (model) send({ type: 'pose', data: detect(model, data.image, data.time) })
  } catch { send({ type: 'error' }) }
  finally { data.image.close() }
}
void init()
