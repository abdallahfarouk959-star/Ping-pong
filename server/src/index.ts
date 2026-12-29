import { createServer } from 'node:http'
import { WebSocketServer, WebSocket } from 'ws'
import { parseRequest } from '../../src/net/protocol'
import { Lobby, type Client } from './rooms'

const lobby = new Lobby()
const host = process.env.HOST ?? '127.0.0.1'
const port = Number(process.env.PORT ?? 8787)
const origins = process.env.ALLOWED_ORIGINS?.split(',').map(o => o.trim()).filter(Boolean)
const http = createServer((req, res) => {
  if (req.url !== '/health') { res.writeHead(404).end(); return }
  res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
  res.end(JSON.stringify({ ok: true, ...lobby.stats }))
})
const wss = new WebSocketServer({ server: http, maxPayload: 24000, perMessageDeflate: false,
  verifyClient: ({ origin }: { origin: string }) => !origins?.length || origins.includes(origin) })
const alive = new Set<WebSocket>()
wss.on('connection', socket => {
  let allowance = 180, last = performance.now()
  const client: Client = { send: msg => {
    if (socket.readyState !== WebSocket.OPEN) return
    if (socket.bufferedAmount > 256000) { socket.close(1013, 'Slow connection'); return }
    socket.send(JSON.stringify(msg))
  } }
  alive.add(socket)
  socket.on('pong', () => alive.add(socket))
  socket.on('message', (data, binary) => {
    const now = performance.now()
    allowance = Math.min(180, allowance + (now - last) * 0.1) - 1
    last = now
    if (allowance < 0) { socket.close(1008, 'Rate limit'); return }
    const message = !binary && parseRequest(data.toString())
    if (!message) { client.send({ type: 'error', message: 'Invalid message.' }); return }
    lobby.process(client, message)
  })
  socket.on('close', () => { alive.delete(socket); lobby.disconnect(client) })
  socket.on('error', () => socket.terminate())
})
let previous = performance.now()
const tick = setInterval(() => {
  const now = performance.now()
  lobby.tick(now, (now - previous) / 1000)
  previous = now
}, 1000 / 120)
const heartbeat = setInterval(() => {
  for (const socket of wss.clients) {
    if (!alive.delete(socket)) socket.terminate()
    else socket.ping()
  }
}, 10000)
function stop() {
  clearInterval(tick); clearInterval(heartbeat)
  for (const socket of wss.clients) socket.terminate()
  wss.close()
  http.close()
}
process.once('SIGTERM', stop)
process.once('SIGINT', stop)
process.once('disconnect', stop)
http.listen(port, host, () => {
  const address = http.address()
  if (!address || typeof address === 'string') throw new Error('Missing TCP address')
  console.log('VELOX listening on port ' + address.port)
  process.send?.({ port: address.port })
})
