import { Cpu, Infinity as Loop, Mouse } from 'lucide-react'
import { motion } from 'framer-motion'
import { playstyles } from '../core/types'
import { SUBTITLE } from '../core/constants'
import { difficulties, type Preferences } from '../storage/preferences'
import { Choice, Primary, ease, type Action } from './ui'

const reveal = {
  hidden: { opacity: 0, y: 16 },
  show: { opacity: 1, y: 0, transition: { duration: 0.62, ease } },
}
export type Modify = (patch: Partial<Preferences>) => void
export function LandingOverlay({ settings: p, update, start, workout, drills, phone }: { settings: Preferences; update: Modify; start: Action; workout: Action; drills: Action; phone: Action }) {
  const rally = p.mode === 'rally'
  return <motion.main className="landing" initial="hidden" animate="show" exit={{ opacity: 0, y: -10, transition: { duration: 0.2 } }}
    variants={{ show: { transition: { staggerChildren: 0.065 } } }}>
    <div className="intro">
      <motion.div variants={reveal} className="eyebrow"><i />{SUBTITLE}</motion.div>
      <h1><motion.span variants={reveal}>Own the</motion.span>{' '}<motion.span variants={reveal}>table<b>.</b></motion.span></h1>
      <motion.p variants={reveal}>Take on the AI or practice endless rallies.</motion.p>
    </div>
    <motion.div className="setup" variants={reveal} data-controls>
      <h2 className="group-label">Quick Match</h2>
      <div className="setup-row"><span>Mode</span>
        <Choice label="Mode" values={['match', 'rally'] as const} selected={p.mode} select={mode => update({ mode })}
          render={value => value === 'match' ? <><Cpu /> vs AI</> : <><Loop /> Rally</>} />
      </div>
      <div className="setup-row"><span>Difficulty</span>
        <Choice label="Difficulty" values={difficulties} selected={p.difficulty} select={difficulty => update({ difficulty })} />
      </div>
      <div className="setup-row"><span>Style</span>
        <Choice label="Playstyle" values={playstyles} selected={p.style} select={style => update({ style })} />
      </div>
      <div className={'setup-row' + (rally ? ' inactive' : '')}><span>Play to</span>
        <Choice label="Match length" values={[7, 11] as const} selected={p.length} select={length => update({ length })}
          disabled={rally} render={value => value + ' points'} />
      </div>
      <Primary action={start}>{rally ? 'Start Rally' : 'Start Match'}</Primary>
      <nav className="mode-actions" aria-label="More ways to play"><button className="secondary mode-link" onClick={workout}>Motion Workout</button>
        <button className="secondary mode-link" onClick={drills}>Drills &amp; Coach</button><button className="secondary mode-link" onClick={phone}>Online / Phone</button></nav>
      <div className="hint"><Mouse size={15} /><span>Move to position · Sweep to drive &amp; spin · Click/Space to serve</span></div>
      <div className="touch-hint">Drag to position · Swipe to spin · Tap to serve</div>
    </motion.div>
  </motion.main>
}
