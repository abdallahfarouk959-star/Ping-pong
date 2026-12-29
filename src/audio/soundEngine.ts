import { HALF_W, clamp } from '../core/constants'
import type { SoundEvent } from '../core/types'

export const stereo = (x: number) => clamp(x / HALF_W * 0.77, -0.92, 0.92)
export function character(event: SoundEvent) {
  if ((event.brush ?? 0) < -56) return 'chop'
  if ((event.brush ?? 0) > 145) return 'brush'
  return event.speed > 7.6 ? 'smash' : 'drive'
}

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
    const now = ctx.currentTime
    const pan = ['paddle', 'table', 'net'].includes(event.kind) ? stereo(event.x) : 0
    const strength = Math.min(1, 0.3 + event.speed * 0.065)
    function voice(hz: number, amount: number, duration: number, noise?: AudioBuffer, offset = 0) {
      if (!ctx || !master) return
      const t = now + offset
      const amp = ctx.createGain()
      amp.gain.setValueAtTime(0.0001, t)
      amp.gain.exponentialRampToValueAtTime(amount, t + 0.0015)
      amp.gain.exponentialRampToValueAtTime(0.0001, t + duration)
      const panner = pan && ctx.createStereoPanner ? ctx.createStereoPanner() : undefined
      if (panner) { panner.pan.value = pan; amp.connect(panner).connect(master) }
      else amp.connect(master)
      const end = () => { amp.disconnect(); panner?.disconnect() }
      if (noise) {
        const source = ctx.createBufferSource(), filter = ctx.createBiquadFilter()
        source.buffer = noise
        filter.type = 'bandpass'
        filter.frequency.value = hz
        source.connect(filter).connect(amp)
        source.onended = () => { source.disconnect(); filter.disconnect(); end() }
        source.start(t)
      } else {
        const osc = ctx.createOscillator()
        osc.frequency.setValueAtTime(hz, t)
        if (duration < 0.15) osc.frequency.exponentialRampToValueAtTime(hz * 0.7, t + duration)
        osc.connect(amp)
        osc.onended = () => { osc.disconnect(); end() }
        osc.start(t); osc.stop(t + duration)
      }
    }
    switch (event.kind) {
      case 'paddle':
        switch (character(event)) {
          case 'chop':
            voice(480, 0.32 * strength, 0.12)
            voice(1860, 0.56 * strength, 0.075, this.noise)
            break
          case 'brush':
            voice(820, 0.36 * strength, 0.064)
            voice(3600 + event.spin * 3, 0.9 * strength, 0.074, this.noise)
            break
          case 'smash':
            voice(840, 0.63 * strength, 0.08)
            voice(1840, 0.27 * strength, 0.043)
            voice(4750, 0.77 * strength, 0.042, this.noise)
            break
          case 'drive':
            voice(710 + event.spin * 0.52, 0.5 * strength, 0.086)
            voice(1480, 0.18 * strength, 0.047)
            voice(3300 + event.spin * 3, 0.68 * strength, 0.057, this.noise)
        }
        break
      case 'table':
        voice(430 + event.speed * 10, strength * 0.46, 0.106)
        voice(1090, 0.15 * strength, 0.085)
        voice(2100, 0.24 * strength, 0.04, this.noise)
        break
      case 'net': voice(4100, 0.19, 0.068, this.noise); break
      case 'serve':
        voice(720, 0.046, 0.083)
        voice(920, 0.05, 0.086, undefined, 0.17)
        break
      case 'work': voice(1120, 0.16, 0.23); break
      case 'rest': voice(510, 0.16, 0.36); break
      case 'point':
        voice(930, 0.082, 0.34); voice(1395, 0.038, 0.31)
        if (event.matchPoint) {
          voice(1180, 0.093, 0.14, undefined, 0.29)
          voice(1180, 0.093, 0.19, undefined, 0.48)
        }
        break
    }
  }
  dispose() {
    this.gain?.disconnect()
    void this.context?.close().catch(() => {})
    this.gain = this.context = this.noise = undefined
  }
}
