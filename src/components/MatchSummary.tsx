import { motion } from 'framer-motion'
import { AnalysisActions, type AnalysisActionsProps } from './AnalysisActions'
import { ghostScore } from '../core/ghost'
import { TouchlessButton } from './TouchlessButton'
import { WorkoutResults } from './WorkoutHud'
import type { GameState } from '../core/types'
import { Primary, spring, type Action } from './ui'

export function MatchSummary({ session, coach, ghosts, state: s, rematch, exit }: AnalysisActionsProps & { state: GameState; rematch: Action; exit: Action }) {
  const tracker = session.motion, workout = session.game.workout
  const online = session.game.network
  const ghost = session.game.ghost
  const tally = workout?.timed ? workout.stats.strokes : s.stats.longest
  const rally = s.config.mode === 'rally'
  return <div className="scrim" data-controls>
    <motion.section className={'card glass summary' + (tracker.input ? ' distant' : '')} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={spring}
      role="dialog" aria-modal="true" aria-label="Session results">
      <div className="eyebrow">{online ? 'Online' : tracker.demo ? 'Demo' : workout?.plan.mode ?? s.config.difficulty} · {rally ? 'Practice' : 'Final score'}</div>
      <h2>{workout ? 'Workout recap' : rally ? 'Rally recap' : s.score.player > s.score.ai ? 'Victory' : 'Defeat'}</h2>
      {!rally && <strong>{s.score.player} – {s.score.ai}</strong>}
      <dl><div><dt>Longest rally</dt><dd>{s.stats.longest}</dd></div>
        <div><dt>Top shot</dt><dd>{s.stats.fastest} km/h</dd></div>
        {!rally && <div><dt>Winners</dt><dd>{s.stats.winners}</dd></div>}
      </dl>
      {workout && <WorkoutResults stats={workout.stats} />}
      {ghost && <p>{tally > ghostScore(ghost) ? 'Ghost beaten' : 'Ghost challenge'} · {tally} vs {ghostScore(ghost)}</p>}
      {online ? <p>{session.online.room?.ready ? 'Waiting for rematch' : session.online.room?.ranked ? 'Local Elo · ' + session.online.rating : 'Private match'}</p> :
        <AnalysisActions session={session} coach={coach} ghosts={ghosts} />}
      {tracker.input ? <>
        <TouchlessButton motion={tracker} action={rematch} label="Rematch" />
        <TouchlessButton motion={tracker} action={exit} label="Exit" />
      </> : <><Primary action={rematch}>{rally ? 'Practice Again' : 'Rematch'}</Primary>
        <button className="quiet" onClick={exit}>Return to Studio</button></>}
    </motion.section>
  </div>
}
