import { randomBytes } from 'node:crypto'
import { defaultConfig, GameEngine } from '../../src/core/engine'
import { NetworkOpponentController, type InputClass } from '../../src/core/network'
import { opposite } from '../../src/core/rules'
import type { GameEvent, Side, SoundEvent } from '../../src/core/types'
import { toSnapshot, type PlayerRequest, type Response, type RoomInfo } from '../../src/net/protocol'
import { codes, fromRole, type ControllerWire, type Role } from '../../src/net/controllerProtocol'

export interface Client {
  send: (message: Response) => void
  room?: Room
  side?: Side
  pairing?: { code: string; role: Role }
}
interface Player {
  client?: Client
  token: string
  input: NetworkOpponentController
  ready: boolean
}
interface Waiting { client: Client; input: InputClass; open: boolean }
type Pair = Partial<Record<Role, Client>>
const sides = ['player','ai'] as const
const ttl = 15000
function error(client: Client, message: string) { client.send({ type: 'error', message }) }

class Room {
  players: Partial<Record<Side, Player>> = {}
  stage: RoomInfo['stage'] = 'lobby'
  game?: GameEngine
  deadline = 0
  private resume: RoomInfo['stage'] = 'live'
  private n = 0
  private lastFrame = 0
  private events: SoundEvent[] = []
  constructor(readonly code: string, readonly ranked: boolean, readonly remove: () => void) {}
  add(client: Client, side: Side, input: InputClass) {
    const slot = { client, token: randomBytes(16).toString('hex'), input: new NetworkOpponentController(input), ready: false }
    this.players[side] = slot
    client.room = this; client.side = side
    this.notify()
  }
  private notify() {
    for (const side of sides) {
      const p = this.players[side], other = this.players[opposite(side)]
      if (!p?.client) continue
      p.client.send({ type: 'room', code: this.code, token: p.token, side, ready: p.ready, joined: !!other?.client,
        opponentReady: !!other?.ready, ranked: this.ranked, stage: this.stage, grace: Math.max(0, Math.ceil(this.deadline - performance.now())) })
    }
  }
  private event(event: GameEvent) {
    if ('speed' in event) this.events.push(event)
    if (event.kind === 'finish') {
      this.stage = 'finished'
      for (const side of sides) this.players[side]!.ready = false
      this.broadcast()
      this.notify()
    }
  }
  ready(side: Side, rematch: boolean) {
    if (this.stage !== (rematch ? 'finished' : 'lobby')) return
    this.players[side]!.ready = true
    const a = this.players.player, b = this.players.ai
    if (a?.ready && a.client && b?.ready && b.client) {
      a.input.restart(); b.input.restart()
      this.game = new GameEngine(a.input, e => this.event(e))
      this.game.seats = { player: a.input, ai: b.input }
      const physical = a.input.inputClass !== 'pointer' || b.input.inputClass !== 'pointer'
      this.game.start({ ...defaultConfig, input: physical ? 'motion' : 'pointer', pace: physical ? 0.78 : 1 })
      this.stage = 'live'
      this.events = []
      this.lastFrame = 0
    }
    this.notify()
    if (this.stage === 'live') this.broadcast()
  }
  input(side: Side, msg: Extract<PlayerRequest, {type:'input'}>) {
    const player = this.players[side]!
    if (this.stage !== 'live' || player.input.inputClass === 'pointer' && msg.hand.swing) return
    player.input.submit(msg.n, msg.hand)
  }
  disconnect(side: Side) {
    this.players[side]!.client = undefined
    if (this.stage !== 'grace') {
      this.resume = this.stage
      this.stage = 'grace'
      this.deadline = performance.now() + ttl
    }
    this.notify()
  }
  reconnect(client: Client, token: string) {
    if (this.stage !== 'grace' || this.deadline <= performance.now()) return false
    const side = sides.find(key => this.players[key]?.token === token && !this.players[key]?.client)
    if (!side) return false
    const p = this.players[side]!
    p.client = client; p.input.restart()
    client.room = this; client.side = side
    if (sides.every(key => !this.players[key] || this.players[key]?.client)) {
      this.deadline = 0
      this.stage = this.resume
    }
    this.notify()
    this.broadcast()
    return true
  }
  close() {
    for (const side of sides) {
      const client = this.players[side]?.client
      if (!client) continue
      client.room = client.side = undefined
      client.send({ type: 'left' })
    }
    this.players = {}; this.game = undefined
    this.remove()
  }
  private broadcast() {
    if (!this.game) return
    this.n++
    for (const key of sides) this.players[key]?.client?.send(toSnapshot(this.game.state, this.n, key, this.events))
    this.events.length = 0
  }
  tick(now: number, dt: number) {
    if (this.stage === 'grace' && now >= this.deadline) { this.close(); return }
    if (this.stage !== 'live' || !this.game) return
    this.game.advance(dt)
    if (now - this.lastFrame >= 1000 / 30) {
      this.lastFrame = now
      this.broadcast()
    }
  }
}
export class Lobby {
  private rooms = new Map<string, Room>()
  private queue: Waiting[] = []
  private pairs = new Map<string, Pair>()
  get stats() { return { rooms: this.rooms.size, queued: this.queue.length, pairs: this.pairs.size } }
  private create(client: Client, input: InputClass, ranked: boolean) {
    let code = ''
    do { code = Array.from(randomBytes(4), n => codes[n % codes.length]).join('') } while (this.rooms.has(code))
    const room = new Room(code, ranked, () => this.rooms.delete(code))
    this.rooms.set(code, room)
    room.add(client, 'player', input)
    return room
  }
  private unqueue(client: Client) { this.queue = this.queue.filter(p => p.client !== client) }
  private unpair(client: Client) {
    const info = client.pairing
    if (!info) return
    const pair = this.pairs.get(info.code)
    if (!pair) return
    const other = info.role === 'host' ? pair.phone : pair.host
    delete pair[info.role]
    client.pairing = undefined
    if (other) other.send({ type: 'paired', connected: false })
    else this.pairs.delete(info.code)
  }
  disconnect(client: Client) {
    this.unqueue(client); this.unpair(client)
    if (client.side) client.room?.disconnect(client.side)
  }
  private forward(client: Client, data: ControllerWire) {
    const info = client.pairing
    if (!info || !fromRole(data, info.role)) return
    const pair = this.pairs.get(info.code)
    const recipient = info.role === 'host' ? pair?.phone : pair?.host
    recipient?.send(data)
  }
  process(client: Client, msg: import('../../src/net/protocol').Request) {
    if (msg.type === 'ping') { client.send({ type: 'pong', time: msg.time }); return }
    if (msg.type === 'leave') {
      this.unqueue(client); this.unpair(client)
      if (client.room) client.room.close()
      else client.send({ type: 'left' })
      return
    }
    if (msg.type === 'pair' || msg.type === 'create' || msg.type === 'quick' || msg.type === 'join' || msg.type === 'reconnect') {
      if (client.pairing || client.room) return error(client, 'Leave the current session before joining another.')
      this.unqueue(client)
      switch (msg.type) {
        case 'pair': {
          const pair = this.pairs.get(msg.code) ?? {}
          if (pair[msg.role]) return error(client, 'That pairing code is already in use.')
          this.pairs.set(msg.code, pair)
          pair[msg.role] = client
          client.pairing = { code: msg.code, role: msg.role }
          const state = { type: 'paired', connected: !!pair.phone && !!pair.host } as const
          pair.phone?.send(state); pair.host?.send(state)
          return
        }
        case 'quick': {
          const i = this.queue.findIndex(p => p.input === msg.input || p.open && msg.open)
          if (i < 0) { this.queue.push({ client, input: msg.input, open: msg.open }); client.send({ type: 'queued' }); return }
          const [other] = this.queue.splice(i, 1)
          this.create(other.client, other.input, true).add(client, 'ai', msg.input)
          return
        }
        case 'create': this.create(client, msg.input, false); return
        case 'join': {
          const room = this.rooms.get(msg.code)
          if (!room || room.ranked || room.players.ai || room.stage !== 'lobby') return error(client, 'Room unavailable. Verify the invitation code.')
          room.add(client, 'ai', msg.input); return
        }
        case 'reconnect':
          if (!this.rooms.get(msg.code)?.reconnect(client, msg.token)) error(client, 'Reconnect window closed. Start a new room.')
          return
      }
    }
    const { side, room } = client
    switch (msg.type) {
      case 'ready': case 'rematch': if (side) room?.ready(side, msg.type === 'rematch'); break
      case 'serve': if (side && room?.stage === 'live') room.game?.serve(side); break
      case 'input': if (side) room?.input(side, msg); break
      default: this.forward(client, msg)
    }
  }
  tick(now: number, dt: number) { for (const room of this.rooms.values()) room.tick(now, dt) }
}
