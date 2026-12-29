import { useEffect, useState } from 'react'
import { Check, Copy, Radio, Smartphone } from 'lucide-react'
import type { StudioSession } from '../session'
import { serverCommand, serverUrl } from '../net/endpoint'
import type { JoinAction, MultiplayerClient } from '../net/multiplayerClient'
import { validCode } from '../net/controllerProtocol'
import { Close, Primary, type Action } from './ui'

export function NetworkStats({ client }: { client: MultiplayerClient }) {
  const [text, update] = useState('')
  useEffect(() => {
    const refresh = () => update((client.ping ?? '—') + ' ms' + (client.remaining ? ' · ' + client.remaining + ' s to reconnect' : ''))
    refresh()
    const timer = window.setInterval(refresh, 650)
    return () => clearInterval(timer)
  }, [client])
  return <span>{text}</span>
}
interface Props {
  session: StudioSession
  server: string
  save: (value: string) => void
  phone: Action
  motion: Action
  close: Action
}
export function OnlineModal({ session, server, save, phone, motion, close }: Props) {
  const client = session.online, room = client.room
  const [address, setAddress] = useState(server || import.meta.env.VITE_GAME_SERVER_URL || '')
  const [code, setCode] = useState(location.hash.startsWith('#room=') ? location.hash.slice(6, 10).toUpperCase() : '')
  const [open, allow] = useState(false)
  const [copied, copy] = useState('')
  const url = serverUrl(address)
  const connect = (action: JoinAction) => {
    session.audio.unlock()
    save(address)
    client.connect(url, action, code, open)
  }
  const invite = location.href.split('#')[0] + '#room=' + room?.code
  const copyInvite = async () => {
    try { await navigator.clipboard.writeText(invite); copy('Invite copied') }
    catch { copy('Select link') }
  }
  return <div className="scrim setup-scrim" data-controls>
    <section role="dialog" aria-modal="true" aria-label="Online play" className="modal glass lobby">
      <header><div><div className="eyebrow"><i />Online / Phone</div><h2>{room ? 'Room ' + room.code : 'Play together'}</h2></div><Close close={close} /></header>
      <div className="room-rating"><span>Local Elo · {client.rating}</span><NetworkStats client={client} /></div>
      {room ? <>
        <strong>{room.stage === 'grace' ? 'Waiting for reconnect' : room.joined ? 'Both players connected' : 'Waiting for player two'}</strong>
        <div className="score-row"><span>{room.ready ? '✓ You are ready' : 'You'}</span><span>{room.opponentReady ? '✓ Opponent ready' : 'Opponent'}</span></div>
        {!room.ranked && <><button className="secondary" onClick={copyInvite}><Copy />{copied || 'Copy invite link'}</button>
          {copied === 'Select link' && <input className="field" value={invite} readOnly onFocus={e => e.currentTarget.select()} />}
          <p>Both players need the same relay address. Share the code or invitation link.</p></>}
        <button className="primary" disabled={room.ready || room.stage === 'grace'} onClick={() => client.ready()}><Check />{room.ready ? 'Ready · Waiting' : 'Ready'}</button>
      </> : client.status !== 'Offline' ? <p role="status">{client.status === 'Queued' ? 'Finding a player · ' + (open ? 'Any Input' : client.input) : client.status}</p> : <>
        <button className="secondary" onClick={phone}><Smartphone />{session.bridge.paired ? 'Phone paired · Manage' : 'Pair phone racket'}</button>
        <div className="choice" role="group" aria-label="Online input">
          <button aria-pressed={client.input === 'pointer'} onClick={() => session.selectOnline('pointer')}>Mouse/Touch</button>
          <button aria-pressed={client.input === 'motion'} onClick={motion}>Webcam</button>
          <button aria-pressed={client.input === 'phone'} onClick={phone}>Phone</button>
        </div>
        <label className="relay-field">Game server<input className="field" aria-label="Game server" placeholder="/ws or wss://your-server" maxLength={512}
          value={address} onChange={e => setAddress(e.currentTarget.value)} /></label>
        {(!url || client.error) && <div className="offline-box"><strong>{client.error || 'Offline / No Server Connected'}</strong>
          <code>{serverCommand}</code><button className="quiet" onClick={() => { setAddress('/ws'); save('/ws') }}>Use local relay · /ws</button></div>}
        <div className="join-row"><input className="field" aria-label="Room code" placeholder="Code" maxLength={4} value={code}
          onChange={e => setCode(e.currentTarget.value.toUpperCase())} />
          <button className="secondary" disabled={!url || !validCode(code, 4)} onClick={() => connect('join')}>Join</button>
          <button className="secondary" disabled={!url} onClick={() => connect('create')}>Create room</button></div>
        <button className="toggle" role="switch" aria-checked={open} onClick={() => allow(!open)}>Any Input<i /></button>
        <p>{open ? 'Cross-input matches require both players to opt in.' : 'Separate queues for pointer and motion or phone.'} Quick matches update Elo on this device only.</p>
        <button className="primary" disabled={!url} onClick={() => connect('quick')}><Radio />Quick Matchmaking</button>
      </>}
      {client.status !== 'Offline' && <button className="secondary" onClick={close}>{room ? 'Leave room' : 'Cancel'}</button>}
    </section>
  </div>
}
export function NetworkNotice({ session, leave }: { session: StudioSession; leave: Action }) {
  const client = session.online
  return <div className="scrim" data-controls><section className="card glass">
    <h2>{client.status === 'Ended' ? 'Room closed' : 'Reconnecting'}</h2>
    <p>{client.error || 'The match is held while both players reconnect.'}</p>
    <NetworkStats client={client} />
    <Primary action={leave}>Return to Studio</Primary>
  </section></div>
}
