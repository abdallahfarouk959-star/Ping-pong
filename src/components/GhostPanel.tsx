import { useState } from 'react'
import { Copy, Play } from 'lucide-react'
import { decodeGhost, encodeGhost, ghostLabel, type Ghost } from '../core/ghost'
import { bestGhost } from '../storage/analysis'
import { Close, Primary, type Action } from './ui'

function Share({ ghost }: { ghost: Ghost }) {
  const [result, setResult] = useState('')
  const link = location.href.split('#')[0] + '#ghost=' + encodeGhost(ghost)
  async function copy() {
    try { await navigator.clipboard.writeText(link); setResult('Copied') }
    catch { setResult('Select link') }
  }
  return <div className="share-row">
    <span>Best {ghostLabel(ghost)}</span><button onClick={copy}><Copy />{result || 'Copy link'}</button>
    {result === 'Select link' && <input className="field" aria-label="Ghost link" value={link} readOnly onFocus={e => e.currentTarget.select()} />}
  </div>
}
export function GhostPanel({ play, close, current }: { play: (ghost: Ghost, motion: boolean) => void; close: Action; current?: Ghost }) {
  const [code, setCode] = useState(location.hash.startsWith('#ghost=') ? location.hash.slice(7) : '')
  const saved = (['Rally','HIIT'] as const).map(mode => current?.mode === mode ? current : bestGhost(mode))
  const challenge = decodeGhost(code.trim().split('#ghost=').at(-1) ?? '')
  return <div className="scrim setup-scrim" data-controls>
    <section className="modal glass" role="dialog" aria-modal="true" aria-label="Ghost challenge">
      <header><div><div className="eyebrow"><i />Ghost challenge</div><h2>Set the pace</h2></div><Close close={close} /></header>
      <p>Beat a friend's best rally or HIIT stroke count. The mint rings show their shot placement and tempo.</p>
      {saved.map(g => g && <div className="ghost-row" key={g.mode}><Share ghost={g} />
        <button aria-label={'Race ' + g.mode} className="icon-btn" onClick={() => setCode(encodeGhost(g))}><Play /></button></div>)}
      <input placeholder="Paste a challenge link or code" aria-label="Paste ghost" className="field" maxLength={2500} value={code} onChange={e => setCode(e.currentTarget.value)} />
      {code && !challenge && <p role="alert">Invalid or incomplete challenge. Copy the entire link and retry.</p>}
      {challenge && <><strong>{ghostLabel(challenge)}</strong><Primary action={() => play(challenge, false)}>Race with Mouse/Touch</Primary>
        <button className="secondary" onClick={() => play(challenge, true)}>Race with motion</button></>}
    </section>
  </div>
}
