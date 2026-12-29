import { ArrowRight, Check } from 'lucide-react'
import type { ReactNode } from 'react'
import { dailyDrill, localDay, type Progression } from '../storage/progression'
import { Close, type Action } from './ui'

export function DrillsPanel({ close, progress, daily, practice, children }: {
  close: Action; progress: Progression; daily: Action; practice: Action; children?: ReactNode
}) {
  const challenge = dailyDrill()
  const done = progress.done.includes(localDay())
  return <div className="scrim setup-scrim" data-controls>
    <section role="dialog" aria-modal="true" aria-label="Drills and Coach" className="modal glass drills-panel">
      <header><div><div className="eyebrow"><i />Daily drill</div><h2>{challenge.title}</h2></div><Close close={close} /></header>
      <button className="primary" onClick={daily}>{done ? <><Check />Complete · Go again</> : challenge.action}<ArrowRight /></button>
      <button className="secondary" onClick={practice}>Ball Machine · 5 drills</button>
      {children}
    </section>
  </div>
}
