import { controllerPacket, decode, fromRole, obj, validCode, type ControllerData, type ControllerSignal, type ControllerWire, type Role, type SensorPacket } from './controllerProtocol'

export type Transport = 'Disconnected' | 'Connecting' | 'Waiting' | 'Relay' | 'Peer' | 'Loopback'
interface Options {
  role: Role
  onData: (data: ControllerData) => void
  onChange?: () => void
}

export class ControllerBridge {
  private socket?: WebSocket
  private pc?: RTCPeerConnection
  private dc?: RTCDataChannel
  private monitor = 0
  private simulated = 0
  private deadline = 0
  private seen = 0
  private lastAck = 0
  private since = 0
  private candidates: RTCIceCandidateInit[] = []
  private peer = false
  status: Transport = 'Disconnected'
  error = ''
  hz = 0
  ping?: number
  axes = { roll: 0, pitch: 0, impulse: 0 }
  get paired() { return this.status === 'Relay' || this.status === 'Peer' || this.status === 'Loopback' }
  constructor(private options: Options) {}
  private update(status: Transport) { this.status = status; this.options.onChange?.() }
  private fail(message: string) {
    this.close()
    this.error = message
    this.update('Disconnected')
  }
  connect(url: string, code: string, peer = false) {
    this.close()
    this.error = ''
    if (!validCode(code)) return this.fail('Enter a valid six-character code.')
    if (!url) return this.fail('Configure a WebSocket relay first.')
    this.peer = peer
    this.update('Connecting')
    try {
      const ws = this.socket = new WebSocket(url)
      this.deadline = window.setTimeout(() => this.fail('The relay did not respond. Check the server address.'), 6500)
      ws.onopen = () => ws.send(JSON.stringify({ type: 'pair', role: this.options.role, code }))
      ws.onerror = ws.onclose = () => this.fail('Relay disconnected. Check the address and reconnect.')
      ws.onmessage = ({ data }: MessageEvent<string>) => {
        const msg = decode(data)
        if (obj(msg) && msg.type === 'paired' && typeof msg.connected === 'boolean') {
          clearTimeout(this.deadline)
          this.releasePeer()
          if (!msg.connected) { this.stopMonitor(); this.update('Waiting'); return }
          this.update('Relay')
          this.startMonitor()
          if (this.peer && this.options.role === 'host') void this.offer()
        } else if (obj(msg) && msg.type === 'error' && typeof msg.message === 'string') this.fail(msg.message.slice(0, 140))
        else this.receive(msg)
      }
    } catch { this.fail('Could not open a WebSocket. Check HTTPS and the relay address.') }
  }
  loopback() {
    this.close()
    this.error = ''
    this.update('Loopback')
    let n = 0
    this.startMonitor()
    this.simulated = window.setInterval(() => {
      const time = performance.now()
      const packet: SensorPacket = { type: 'sensor', time, n: ++n, acc: [0, n % 21 < 3 ? 12 : 0, n % 21 < 3 ? -9 : 0],
        gyro: [0,0,0], roll: 6 * Math.sin(n / 17), pitch: 0, hand: 'Right', sensitivity: 1 }
      this.receive(decode(JSON.stringify(packet)))
    }, 33)
  }
  private receive(msg: unknown) {
    const from = this.options.role === 'host' ? 'phone' : 'host'
    if (!this.paired || !controllerPacket(msg) || !fromRole(msg, from)) return
    if (msg.type === 'ice' || msg.type === 'signal') { void this.signal(msg); return }
    if (msg.type === 'echo') { this.send({ type: 'ack', time: msg.time }); return }
    if (msg.type === 'ack') {
      this.lastAck = performance.now()
      this.ping = Math.round(Math.max(0, this.lastAck - msg.time))
      return
    }
    if (msg.type === 'sensor') {
      this.seen++
      Object.assign(this.axes, { roll: msg.roll, pitch: msg.pitch, impulse: Math.max(0, -msg.acc[2] * 0.16 * msg.sensitivity) })
    }
    this.options.onData(msg)
  }
  send(message: ControllerData) {
    if (this.status === 'Loopback') {
      if (message.type === 'echo') this.receive({ type: 'ack', time: message.time })
      else this.options.onData(message)
      return
    }
    if (!this.paired || !fromRole(message, this.options.role)) return
    if (message.type === 'sensor' && this.options.role === 'phone') this.seen++
    if (this.dc?.readyState === 'open') {
      try {
        if (this.dc.bufferedAmount < 65536) this.dc.send(JSON.stringify(message))
        return
      } catch { this.fallback() }
    }
    this.relay(message)
  }
  private relay(message: ControllerWire) {
    if (this.socket?.readyState === WebSocket.OPEN && this.socket.bufferedAmount < 65536) this.socket.send(JSON.stringify(message))
  }
  private startMonitor() {
    this.stopMonitor()
    this.since = this.lastAck = performance.now()
    this.monitor = window.setInterval(() => {
      const now = performance.now()
      if (now - this.lastAck > 7000) return this.fail('Controller timed out. Reconnect both devices.')
      this.hz = Math.round(1000 * this.seen / (now - this.since))
      this.seen = 0; this.since = now
      this.send({ type: 'echo', time: now })
    }, 1000)
  }
  private stopMonitor() {
    clearInterval(this.monitor)
    this.seen = this.hz = 0; this.ping = undefined
  }
  private channel(dc: RTCDataChannel) {
    this.dc = dc
    dc.onopen = () => this.update('Peer')
    dc.onclose = dc.onerror = () => this.fallback()
    dc.onmessage = ({ data }: MessageEvent<string>) => this.receive(decode(data))
  }
  private connection() {
    if (this.pc) return this.pc
    const pc = this.pc = new RTCPeerConnection({ iceServers: [] })
    pc.ondatachannel = e => this.channel(e.channel)
    pc.onicecandidate = ({ candidate: c }) => {
      if (c) this.relay({ type: 'ice', candidate: c.candidate, index: c.sdpMLineIndex ?? 0, mid: c.sdpMid ?? '0' })
    }
    pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed') this.fallback() }
    return pc
  }
  private async offer() {
    try {
      const pc = this.connection()
      this.channel(pc.createDataChannel('velox'))
      const offer = await pc.createOffer()
      await pc.setLocalDescription(offer)
      if (this.pc === pc && offer.sdp) this.relay({ type: 'signal', description: { type: 'offer', sdp: offer.sdp } })
    } catch { this.fallback() }
  }
  private async signal(msg: ControllerSignal) {
    if (!this.peer) return
    try {
      const pc = this.connection()
      if (msg.type === 'ice') {
        const ice = { candidate: msg.candidate, sdpMLineIndex: msg.index, sdpMid: msg.mid }
        if (pc.remoteDescription) await pc.addIceCandidate(ice)
        else if (this.candidates.length < 24) this.candidates.push(ice)
        return
      }
      await pc.setRemoteDescription(msg.description)
      for (const ice of this.candidates.splice(0)) await pc.addIceCandidate(ice)
      if (msg.description.type === 'offer') {
        const answer = await pc.createAnswer()
        await pc.setLocalDescription(answer)
        if (this.pc === pc && answer.sdp) this.relay({ type: 'signal', description: { type: 'answer', sdp: answer.sdp } })
      }
    } catch { this.fallback() }
  }
  private fallback() {
    this.releasePeer()
    if (this.status === 'Peer') this.update('Relay')
  }
  private releasePeer() {
    if (this.dc) {
      this.dc.onmessage = this.dc.onopen = this.dc.onclose = this.dc.onerror = null
      this.dc.close(); this.dc = undefined
    }
    if (this.pc) {
      this.pc.ondatachannel = this.pc.onicecandidate = this.pc.onconnectionstatechange = null
      this.pc.close(); this.pc = undefined
    }
    this.candidates = []
  }
  close() {
    clearTimeout(this.deadline); clearInterval(this.simulated); this.stopMonitor()
    this.releasePeer()
    if (this.socket) {
      this.socket.onopen = this.socket.onmessage = this.socket.onclose = this.socket.onerror = null
      this.socket.close()
      this.socket = undefined
    }
    this.status = 'Disconnected'
  }
}
