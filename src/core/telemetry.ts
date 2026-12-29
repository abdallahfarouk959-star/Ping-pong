export class FrameTelemetry {
  fps = 0
  milliseconds = 0
  private elapsed = 0
  private frames = 0
  sample(delta: number) {
    if (!Number.isFinite(delta) || delta <= 0 || delta > 0.5) return
    this.elapsed += delta
    this.frames++
    if (this.elapsed < 0.5) return
    this.fps = this.frames / this.elapsed
    this.milliseconds = this.elapsed * 1000 / this.frames
    this.elapsed = this.frames = 0
  }
}
