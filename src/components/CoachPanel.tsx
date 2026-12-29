import { useState } from 'react'
import { analyze, depths, filters, selected, targetFor, type ShotFilter } from '../core/coach'
import { clamp, HALF_L, HALF_W } from '../core/constants'
import type { Analysis } from '../storage/analysis'
import { defaultPlan, type WorkoutPlan } from '../core/workout'
import { Choice, Close, Primary, type Action } from './ui'

export function CoachPanel({ data, close, train }: { data: Analysis; close: Action; train: (plan: WorkoutPlan) => void }) {
  const [filter, setFilter] = useState<ShotFilter>('All Shots')
  const { hand, shots } = data
  const { insights, weakness } = analyze(shots, hand)
  const marks = shots.filter(s => selected(s, filter))
  const right = hand === 'Right'
  return <div className="scrim setup-scrim" data-controls>
    <section className="modal glass coach" role="dialog" aria-label="Shot analysis" aria-modal="true">
      <header><div><div className="eyebrow"><i />AI Coach · {hand} hand</div><h2>Shot map</h2></div><Close close={close} /></header>
      <Choice label="Shot filter" values={filters} selected={filter} select={setFilter} />
      <div className="coach-grid">
        <figure><svg role="img" aria-label={marks.length + ' recorded shots'} viewBox="0 0 218 340">
          <rect x="24" y="18" width="170" height="304" fill="#1e3848" stroke="#edf4ff" strokeWidth="2" />
          <path d="M109 18V322 M24 69H194 M24 119H194 M24 221H194 M24 271H194" stroke="#c7deef66" strokeDasharray="4 3" />
          <path d="M15 170H203" stroke="white" strokeWidth="3" />
          {[-1,1].map(i => <g key={i}>{depths.map((depth, j) => <text key={depth} x="109" y={174 + i * (25 + 51 * j)}>{depth}</text>)}</g>)}
          <text x="67" y="12">{right ? 'BH' : 'FH'}</text><text x="151" y="12">{right ? 'FH' : 'BH'}</text>
          <text x="109" y="337">YOU</text>
          {marks.map(({ mark, side, x, z }, i) => {
            const cx = 109 + clamp(x / HALF_W, -1.17, 1.17) * 85, cy = 170 + clamp(z / HALF_L, -1.03, 1.03) * 152
            return mark === 'error' ? <path key={i} d={'M' + (cx-3) + ' ' + (cy-3) + 'l6 6m0 -6l-6 6'} stroke="#ff755d" strokeWidth="2.5" /> :
              <circle key={i} cx={cx} cy={cy} r={mark === 'landing' ? 3.2 : 4.5} fill={mark === 'miss' ? '#ff624f' : mark === 'winner' ? '#71f0ce' : side === 'ai' ? '#aebbe3' : '#f5f7fc'} opacity={mark === 'landing' ? 0.64 : 1} />
          })}
        </svg><figcaption>{marks.length} {marks.length === 1 ? 'mark' : 'marks'} · misses in red</figcaption></figure>
        <div className="coach-advice"><h3>From your points</h3>{insights.map(line => <p key={line}>{line}</p>)}
          {!insights.length && <p>Finish a point to see placement trends.</p>}
          <div className="legend">● Your shot · <span>● Winner</span><br />● Opponent · <b>● Miss · × Fault</b></div>
        </div>
      </div>
      {weakness && <Primary action={() => train({ ...defaultPlan, mode: 'Ball Machine', hand, target: targetFor(weakness, hand) })}>Train This Weakness</Primary>}
    </section>
  </div>
}
