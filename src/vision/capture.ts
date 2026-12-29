import type { PoseLandmarker } from '@mediapipe/tasks-vision'
import { lighting, type Lighting } from './lighting'
import type { Progress, VisionResult } from './poseModel'
import type { Response } from './poseWorker'

export interface VideoCallbacks {
  progress: (p: Progress) => void
  frame: (result: VisionResult, light: Lighting) => void
  error: (reason: string) => void
}
const downloadError = 'Motion files unavailable. Connect once to download Pose Lite, then retry. You can also play offline with the demo or pointer.'

export class PoseCapture {
  readonly camera = document.createElement('video')
  readonly canvas = document.createElement('canvas')
  private context: CanvasRenderingContext2D
  private stream?: MediaStream
  private worker?: Worker
  private tracker?: PoseLandmarker
  private light: Lighting = 'Good'
  private sampledAt = -Infinity
  private queued = false
  private last = -Infinity
  private videoTime = -1
  private frameId = 0
  private timeout = 0
  private cancel = new AbortController()
  private infer?: (image: HTMLCanvasElement, ts: number) => VisionResult
  backend = 'Worker'

  constructor(private callbacks: VideoCallbacks) {
    this.camera.playsInline = this.camera.muted = true
    this.canvas.width = 320; this.canvas.height = 240
    this.context = this.canvas.getContext('2d', { willReadFrequently: true })!
    this.context.setTransform(-1, 0, 0, 1, 320, 0)
  }
  private fail(text: string) {
    if (this.cancel.signal.aborted) return
    this.stop()
    this.callbacks.error(text)
  }
  async start() {
    if (!navigator.mediaDevices?.getUserMedia) return this.fail('No camera access. Open on localhost or HTTPS and check your webcam.')
    this.callbacks.progress({ text: 'Waiting for camera access', value: 0 })
    this.timeout = window.setTimeout(() => this.fail('Camera permission timed out. Allow camera access and retry.'), 30000)
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: {
        width: { ideal: 320 }, height: { ideal: 240 }, frameRate: { ideal: 30, max: 30 }, facingMode: 'user',
      }, audio: false })
      if (this.cancel.signal.aborted) { stream.getTracks().forEach(t => t.stop()); return }
      this.stream = stream
      stream.getVideoTracks()[0].onended = () => this.fail('The camera disconnected. Retry to reconnect.')
      this.camera.srcObject = stream
      await this.camera.play()
    } catch (e) {
      this.fail(e instanceof DOMException && e.name === 'NotAllowedError' ? 'Camera permission denied. Allow access in site settings and retry.' : 'No available webcam. Check the camera and close other video apps.')
      return
    }
    if (this.cancel.signal.aborted) return
    clearTimeout(this.timeout)
    this.timeout = window.setTimeout(() => this.fail(downloadError), 90000)
    this.callbacks.progress({ text: 'Loading motion files', value: 0 })
    if (typeof OffscreenCanvas === 'undefined' || !window.Worker || !window.createImageBitmap) return this.fallback()
    try {
      const worker = this.worker = new Worker(new URL('./poseWorker.ts', import.meta.url), { type: 'module' })
      worker.onmessage = ({ data }: MessageEvent<Response>) => {
        if (data.type === 'progress') this.callbacks.progress(data.data)
        if (data.type === 'unsupported') void this.fallback()
        if (data.type === 'error') this.fail(downloadError)
        if (data.type === 'ready') this.ready()
        if (data.type === 'pose') { this.queued = false; this.callbacks.frame(data.data, this.light) }
      }
      worker.onerror = () => this.fail('The tracker stopped. Retry or switch to Mouse/Touch.')
    } catch { await this.fallback() }
  }
  private async fallback() {
    this.worker?.terminate()
    this.worker = undefined
    this.backend = 'Main · 15 Hz'
    try {
      const { createPoseModel, detect } = await import('./poseModel')
      if (this.cancel.signal.aborted) return
      const model = await createPoseModel(document.createElement('canvas'), this.callbacks.progress, this.cancel.signal)
      if (this.cancel.signal.aborted) { model.close(); return }
      this.tracker = model
      this.infer = (image, ts) => detect(model, image, ts)
      this.ready()
    } catch { this.fail(downloadError) }
  }
  private ready() {
    clearTimeout(this.timeout)
    if (this.cancel.signal.aborted) return
    this.callbacks.progress({ text: 'Tracking', value: 1 })
    this.frameId = requestAnimationFrame(this.tick)
  }
  private tick = (now: number) => {
    this.frameId = requestAnimationFrame(this.tick)
    const video = this.camera
    if (this.queued || now - this.last < (this.worker ? 31 : 65) || video.readyState < 2 || this.videoTime === video.currentTime) return
    this.last = now
    this.videoTime = video.currentTime
    const w = Math.min(video.videoWidth, video.videoHeight * 4 / 3), h = w * 3 / 4
    this.context.drawImage(video, (video.videoWidth - w) / 2, (video.videoHeight - h) / 2, w, h, 0, 0, 320, 240)
    if (now - this.sampledAt > 400) {
      this.light = lighting(this.context.getImageData(0, 0, 320, 240).data, 320)
      this.sampledAt = now
    }
    if (this.worker) {
      this.queued = true
      void createImageBitmap(this.canvas).then(image => {
        if (this.worker) this.worker.postMessage({ type: 'frame', image, time: now }, [image])
        else image.close()
      }).catch(() => this.fail('Camera frame unavailable. Please retry.'))
    } else if (this.infer) {
      try { this.callbacks.frame(this.infer(this.canvas, now), this.light) }
      catch { this.fail('Tracking stopped. Please retry.') }
    }
  }
  stop() {
    this.cancel.abort()
    clearTimeout(this.timeout)
    cancelAnimationFrame(this.frameId)
    this.worker?.terminate()
    this.worker = undefined
    this.tracker?.close()
    this.tracker = this.infer = undefined
    this.stream?.getTracks().forEach(t => { t.onended = null; t.stop() })
    this.camera.pause()
    this.camera.srcObject = null
  }
}
