import { Check, LogOut, Pause, Play, RotateCcw, Settings2 } from 'lucide-react'
import { motion } from 'framer-motion'
import type { GameState } from '../core/types'
import { Brand, IconButton, Primary, spring, type Action } from './ui'

import { AnalysisActions, type AnalysisActionsProps } from './AnalysisActions'
import { ghostLabel } from '../core/ghost'
import { SkeletonPip } from './SkeletonPip'
import { TouchlessButton } from './TouchlessButton'
import { NetworkStats } from './OnlineModal'
import { WorkoutHud } from './WorkoutHud'
import { FullscreenButton } from './FullscreenButton'

interface Props extends AnalysisActionsProps {
  state: GameState
  pause: Action
  rematch: Action
  exit: Action
  settings: Action
  summary: Action
  panel: boolean
}
export function GameHud({ session, coach, ghosts, state: s, pause, rematch, exit, settings, summary, panel }: Props) {
  const online = session.game.network
  const rival = online ? 'Rival' : 'AI'
  const tracker = session.motion
  const workout = session.game.workout
  const active = !!tracker.input
  const practice = s.config.mode === 'rally'
  const deuce = Math.min(s.score.player, s.score.ai) >= s.config.length - 1
  const server = s.server === 'player'
  return <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.18 }} className={'hud' + (active ? ' distant' : '')}>
    {session.game.ghost && <div className="ghost-label">Ghost · {ghostLabel(session.game.ghost)}</div>}
    {active && <SkeletonPip motion={tracker} />}
    {workout && <WorkoutHud workout={workout} />}
    {active && !s.paused && <div className="dwell-actions" data-controls>
      {!online && <TouchlessButton label="Pause" motion={tracker} action={pause} />}
      {server && s.phase === 'ready' && <TouchlessButton label="Serve" motion={tracker} action={() => session.game.serve()} />}
    </div>}
    <header className="bar" inert={s.paused}>
      <Brand />
      <div className="score glass" aria-live="polite">
        {practice ? <><span>Rally</span><strong>{s.rally}</strong><span>Best</span><strong>{s.stats.longest}</strong></> : <>
          <span>{server && <i />} You</span><strong>{s.score.player}</strong><small>–</small><strong>{s.score.ai}</strong><span>{rival} {!server && <i />}</span>
        </>}
      </div>
      <div className="actions" data-controls>
        <FullscreenButton />
        {!active && !online && <IconButton onClick={pause} label="Pause"><Pause /></IconButton>}
        {!online && <IconButton onClick={settings} label="Settings"><Settings2 /></IconButton>}
        <IconButton onClick={practice ? summary : exit} label={practice ? 'End rally' : 'Exit match'}>{practice ? <Check /> : <LogOut />}</IconButton>
      </div>
    </header>
    <div className="hud-meta">{online ? <>Room {session.online.room?.code}<NetworkStats client={session.online} /></> : workout ? workout.plan.mode === 'Ball Machine' ? workout.plan.target ? 'Coach target' : workout.plan.drill : workout.plan.mode : s.config.difficulty + ' ' + (s.config.style ?? '')}<span>·</span>{practice ? 'Practice' : deuce ? s.score.ai === s.score.player ? 'Deuce' : 'Advantage ' + (s.score.ai > s.score.player ? rival : 'You') : 'First to ' + s.config.length}</div>
    <div className="telemetry">
      {!practice && <div><b>{s.rally}</b> Rally</div>}
      <div><motion.b key={s.speed + '-' + s.rally} initial={s.speed > 28 ? { scale: 1.25, color: '#ff565b' } : false}
        animate={{ scale: 1, color: '#eceff4' }} transition={spring}>{s.speed}</motion.b> km/h</div>
    </div>
    {!s.paused && !workout && !active && s.phase === 'ready' && <motion.div className="serve glass" initial={{ opacity: 0, y: 5, x: '-50%' }} animate={{ opacity: 1, y: 0, x: '-50%' }}>
      {server ? s.config.input === 'phone' ? 'Tap Serve / Trigger or Space' : <><span className="desktop-copy">Click or Space to serve</span><span className="touch-copy">Tap to serve</span></> : rival + ' to serve'}
    </motion.div>}
    {s.phase === 'freeze' && !s.paused && <div className="point glass" aria-live="polite">
      {practice ? s.rally + (s.rally === 1 ? ' return' : ' returns') : s.point === 'player' ? 'Your point' : rival + ' point'} <span>{s.reason}</span>
    </div>}
    {s.paused && !panel && <div className="scrim" data-controls>
      <section className="card glass" role="dialog" aria-modal="true" aria-label="Pause menu">
        <h2>Paused</h2>
        {s.config.input === 'phone' && !session.bridge.paired && <p>Controller disconnected. Reconnect your phone or return to the Studio to pair again.</p>}
        {active && <p>{tracker.error || 'Hover the luminous hand ring over a large button for 0.8 seconds.'}</p>}
        {active ? <TouchlessButton label="Resume" action={pause} motion={tracker} /> : <Primary action={pause}><Play size={16} />Resume</Primary>}
        {active ? <TouchlessButton label="Rematch" action={rematch} motion={tracker} /> : <button className="secondary" onClick={rematch}><RotateCcw />Restart</button>}
        {active ? <TouchlessButton label={practice ? 'Finish' : 'Exit'} action={practice ? summary : exit} motion={tracker} /> :
          <button className="quiet" onClick={practice ? summary : exit}>{practice ? 'End Rally' : 'Return to Studio'}</button>}
        <div className="laptop-actions">{active && <small>At laptop · click these tools</small>}
          <AnalysisActions session={session} coach={coach} ghosts={ghosts} />
          <button className="secondary" onClick={settings}><Settings2 />Settings</button>
        </div>
      </section>
    </div>}
  </motion.div>
}
