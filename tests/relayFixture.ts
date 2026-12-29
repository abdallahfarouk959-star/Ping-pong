import { fork } from 'node:child_process'
import { once } from 'node:events'
import { resolve } from 'node:path'
import { obj } from '../src/net/controllerProtocol'
import { parseResponse, type Request, type Response } from '../src/net/protocol'

export async function startRelay() {
  const child = fork('src/index.ts', [], { cwd: resolve('server'), execArgv: ['--import', 'tsx'],
    env: { ...process.env, PORT: '0', HOST: '127.0.0.1', ALLOWED_ORIGINS: '' }, silent: true })
  let logs = ''
  child.stderr?.on('data', chunk => { logs += String(chunk) })
  const port = await new Promise<number>((resolvePort, reject) => {
    const timer = setTimeout(() => { child.kill(); reject(new Error('Server timeout ' + logs)) }, 12000)
    child.once('exit', () => { clearTimeout(timer); reject(new Error('Server exited ' + logs)) })
    child.once('error', err => { clearTimeout(timer); reject(err) })
    child.once('message', msg => {
      if (!obj(msg) || typeof msg.port !== 'number') return
      clearTimeout(timer); resolvePort(msg.port)
    })
  })
  const host = '127.0.0.1:' + port
  return {
    url: 'ws://' + host + '/ws',
    async health() {
      const res = await fetch('http://' + host + '/health')
      return await res.json() as { ok: boolean; rooms: number; pairs: number; queued: number }
    },
    async close() {
      if (child.exitCode !== null) return
      const done = once(child, 'exit')
      if (child.connected) child.disconnect()
      const force = setTimeout(() => child.kill(), 2000)
      await done
      clearTimeout(force)
      if (logs) throw new Error(logs)
    },
  }
}

export async function peer(url: string) {
  const socket = new WebSocket(url)
  socket.binaryType = 'arraybuffer'
  const messages: Response[] = []
  let invalid = ''
  socket.addEventListener('message', ({ data }: MessageEvent<string>) => {
    const m = parseResponse(data)
    if (m) messages.push(m)
    else invalid = data
  })
  await new Promise<void>((accept, fail) => {
    socket.addEventListener('open', () => accept(), { once: true })
    socket.addEventListener('error', () => fail(new Error('WebSocket refused')), { once: true })
  })
  return {
    socket, messages,
    send(msg: Request) { socket.send(JSON.stringify(msg)) },
    async next<T extends Response['type']>(type: T, matches: (msg: Extract<Response, { type: T }>) => boolean = () => true, timeout = 5000) {
      const start = performance.now()
      while (performance.now() - start < timeout) {
        if (invalid) throw new Error('Server produced invalid packet ' + invalid.slice(0, 650))
        const i = messages.findIndex(m => m.type === type && matches(m as Extract<Response, { type: T }>))
        if (i >= 0) return messages.splice(i, 1)[0] as Extract<Response, { type: T }>
        await new Promise(r => setTimeout(r, 8))
      }
      throw new Error('No ' + type + ' message. Last packet ' + JSON.stringify(messages.at(-1)))
    },
    async close() {
      if (socket.readyState === WebSocket.CLOSED) return
      const done = new Promise<void>(resolve => socket.addEventListener('close', () => resolve(), { once: true }))
      socket.close()
      await done
    },
  }
}
