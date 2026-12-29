import { motion } from 'framer-motion'
import type { GameState } from '../core/types'
import { Primary, spring, type Action } from './ui'

export function MatchSummary({ state: s, rematch, exit }: { state: GameState; rematch: Action; exit: Action }) {
  const rally = s.config.mode === 'rally'
  return <div className="scrim" data-controls>
    <motion.section className="card glass summary" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={spring}
      role="dialog" aria-modal="true" aria-label="Session results">
      <div className="eyebrow">{s.config.difficulty} · {rally ? 'Practice' : 'Final score'}</div>
      <h2>{rally ? 'Rally recap' : s.score.player > s.score.ai ? 'Victory' : 'Defeat'}</h2>
      {!rally && <strong>{s.score.player} – {s.score.ai}</strong>}
      <dl><div><dt>Longest rally</dt><dd>{s.stats.longest}</dd></div>
        <div><dt>Top shot</dt><dd>{s.stats.fastest} km/h</dd></div>
        {!rally && <div><dt>Winners</dt><dd>{s.stats.winners}</dd></div>}
      </dl>
      <Primary action={rematch}>{rally ? 'Practice Again' : 'Rematch'}</Primary>
      <button className="quiet" onClick={exit}>Return to Studio</button>
    </motion.section>
  </div>
}
