import type { SoundEvent } from '../core/types'

export class SoundEngine {
  private context?: AudioContext
  private gain?: GainNode
  private noise?: AudioBuffer
  private volume = 0.65
  private muted = false

  unlock() {
    if (!window.AudioContext || this.muted) return
    if (!this.context) {
      const ctx = this.context = new AudioContext()
      this.gain = ctx.createGain()
      this.gain.connect(ctx.destination)
      this.gain.gain.value = this.volume
      this.noise = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 0.075), ctx.sampleRate)
      const samples = this.noise.getChannelData(0)
      for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1
    }
    if (this.context.state === 'suspended') void this.context.resume().catch(() => {})
  }
  setVolume(value: number) { this.volume = value; this.update() }
  setMuted(value: boolean) { this.muted = value; this.update() }
  private update() {
    this.gain?.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.context!.currentTime, 0.01)
  }
  play(event: SoundEvent) {
    const ctx = this.context, master = this.gain
    if (!ctx || !master || this.muted || ctx.state !== 'running') return
    const t = ctx.currentTime
    const strength = Math.min(1, 0.3 + event.speed * 0.065)
    function voice(hz: number, amount: number, duration: number, noise?: AudioBuffer) {
      if (!ctx || !master) return
      const amp = ctx.createGain()
      amp.gain.setValueAtTime(0.0001, t)
      amp.gain.exponentialRampToValueAtTime(amount, t + 0.0015)
      amp.gain.exponentialRampToValueAtTime(0.0001, t + duration)
      amp.connect(master)
      if (noise) {
        const source = ctx.createBufferSource(), filter = ctx.createBiquadFilter()
        source.buffer = noise
        filter.type = 'bandpass'
        filter.frequency.value = hz
        source.connect(filter).connect(amp)
        source.start(t)
      } else {
        const osc = ctx.createOscillator()
        osc.frequency.setValueAtTime(hz, t)
        if (duration < 0.15) osc.frequency.exponentialRampToValueAtTime(hz * 0.7, t + duration)
        osc.connect(amp)
        osc.start(t); osc.stop(t + duration)
      }
    }
    switch (event.kind) {
      case 'paddle':
        voice(710 + event.spin * 0.52, 0.5 * strength, 0.086)
        voice(1480, 0.18 * strength, 0.047)
        voice(3300 + event.spin * 3, 0.68 * strength, 0.057, this.noise)
        break
      case 'table':
        voice(430 + event.speed * 10, strength * 0.46, 0.106)
        voice(1090, 0.15 * strength, 0.085)
        voice(2100, 0.24 * strength, 0.04, this.noise)
        break
      case 'net': voice(4100, 0.19, 0.068, this.noise); break
      case 'serve': voice(760, 0.036, 0.16); break
      case 'work': voice(1120, 0.16, 0.23); break
      case 'rest': voice(510, 0.16, 0.36); break
      case 'point': voice(930, 0.082, 0.34); voice(1395, 0.038, 0.31); break
    }
  }
  dispose() { void this.context?.close() }
}
