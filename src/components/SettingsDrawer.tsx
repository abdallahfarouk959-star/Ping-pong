import { useEffect, useRef } from 'react'
import { motion } from 'framer-motion'
import { ArrowUpDown, Hand, MousePointer2, Play, Zap } from 'lucide-react'
import { arenas, colors, themes } from '../core/types'
import { achievements, type Progression } from '../storage/progression'
import { ActivityChart } from './WorkoutHud'
import { cameras, eyeHeights } from '../scene/camera'
import { difficulties, type Preferences, type Records } from '../storage/preferences'
import type { Modify } from './LandingOverlay'
import { Choice, Close, spring, type Action } from './ui'
import { FullscreenButton } from './FullscreenButton'
import { graphicsModes } from '../scene/quality'

function Toggle({ name, value, change }: { name: string; value: boolean; change: Action }) {
  return <button className="toggle" role="switch" aria-checked={value} onClick={change}><span>{name}</span><i /></button>
}
function Instructions() {
  return <div className="instructions">
    <p><Play />Click, tap or press Space to serve. Move sideways first to place the ball.</p>
    <p><MousePointer2 />Move or drag to line up the paddle. Meet the ball after one bounce. Contact is automatic.</p>
    <p><ArrowUpDown />Sweep up for topspin, down for slice or sideways for a curving shot.</p>
    <p><Zap />Hold the pointer down through contact for a faster drive.</p>
    <p><Hand />Win by two points. Serve changes every two points, then every point at deuce.</p>
    <h3>Keyboard</h3>
    <dl>{[['Serve or rematch','Space'],['Pause / resume','Esc / P'],['Fullscreen','F'],['Mute or unmute','M'],['Restart','R']].map(([name, key]) =>
      <div key={key}><dt>{name}</dt><dd><kbd>{key}</kbd></dd></div>)}</dl>
  </div>
}
interface Props {
  help: boolean
  motion: boolean
  settings: Preferences
  update: Modify
  data: Records
  progress: Progression
  reset: Action
  close: Action
}
export function SettingsDrawer({ help, motion: active, settings: p, update, data, progress, reset, close }: Props) {
  const panel = useRef<HTMLElement>(null)
  useEffect(() => {
    const previous = document.activeElement
    panel.current?.focus()
    return () => { if (previous instanceof HTMLElement) previous.focus() }
  }, [])
  return <motion.div className="scrim drawer-wrap" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
    data-controls onPointerDown={e => { if (e.target === e.currentTarget) close() }}>
    <motion.aside ref={panel} tabIndex={-1} role="dialog" aria-label={help ? 'How to play' : 'Settings'} aria-modal="true"
      initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }} transition={spring} className="drawer glass">
      <div className="flex items-center justify-between"><h2>{help ? 'How to play' : 'Settings'}</h2><Close close={close} /></div>
      {help ? <Instructions /> : <>
        <h3>Graphics Quality</h3>
        <Choice label="Graphics Quality" values={graphicsModes} selected={p.graphics} select={graphics => update({ graphics })} />
        <p className="setting-note">Auto uses a conservative preset on devices with 8 GB RAM or fewer than five logical cores.</p>
        <Toggle name="Stats" value={p.stats} change={() => update({ stats: !p.stats })} />
        <div className="display-action"><span>Fullscreen · F</span><FullscreenButton /></div>
        <h3>Mouse Capture</h3>
        <Choice label="Mouse Capture" values={['Pointer Lock', 'Free Cursor'] as const} selected={p.mouseCapture ? 'Pointer Lock' : 'Free Cursor'} select={v => update({ mouseCapture: v === 'Pointer Lock' })} />
        <h3>Motion</h3>
        <Toggle name="Motion Debug Overlay" value={p.motionDebug} change={() => update({ motionDebug: !p.motionDebug })} />
        <label className="slider">Swing Assist / Forgiveness <output>{Math.round(p.forgiveness * 100)}%</output>
          <input type="range" min="0" max="1" step="0.05" value={p.forgiveness} onChange={e => update({ forgiveness: e.currentTarget.valueAsNumber })} />
        </label>
        <label className="slider">Sensitivity <output>{p.sensitivity.toFixed(2)}×</output>
          <input type="range" min="0.55" max="1.8" step="0.05" value={p.sensitivity} onChange={e => update({ sensitivity: e.currentTarget.valueAsNumber })} />
        </label>
        <h3>{active ? 'Motion camera' : 'Camera'}</h3>
        <Choice label="Camera" values={cameras} selected={active ? p.motionCamera : p.camera}
          select={camera => update(active ? { motionCamera: camera } : { camera })} />
        {active && <label className="slider">Game pace <output>{p.pace.toFixed(2)}×</output>
          <input type="range" min="0.6" max="1" step="0.01" value={p.pace} onChange={e => update({ pace: e.currentTarget.valueAsNumber })} />
        </label>}
        <h3>Eye height · Table-Level</h3>
        <Choice label="Eye height" values={eyeHeights} selected={p.eyeHeight} select={eyeHeight => update({ eyeHeight })}
          render={v => (v === 160 ? 'Short' : v === 175 ? 'Standard' : 'Tall') + ' · ' + v} />
        <h3>Arena</h3><Choice label="Arena" values={arenas} selected={p.arena} select={arena => update({ arena })} />
        <h3>Paddle</h3><Choice label="Paddle color" values={colors} selected={p.color} select={color => update({ color })}
          render={v => <><i className={'swatch ' + v} />{v[0].toUpperCase() + v.slice(1)}</>} />
        <h3>Ball</h3><Choice label="Ball" values={['White','Orange'] as const} selected={p.ball} select={ball => update({ ball })} render={v => <><i className={'swatch ' + v} />{v}</>} />
        <h3>Table</h3><Choice label="Table" values={themes} selected={p.theme} select={theme => update({ theme })} render={v => <><i className={'swatch ' + v} />{{ slate: 'Tournament Slate', navy: 'Deep Navy', emerald: 'Club Emerald' }[v]}</>} />
        <div className="toggles">
          <Toggle name="Paddle cursor" value={p.cursor} change={() => update({ cursor: !p.cursor })} />
          <Toggle name="Sound" value={p.sound} change={() => update({ sound: !p.sound })} />
          <label className="slider">Volume <output>{Math.round(p.volume * 100)}%</output>
            <input type="range" min="0" max="1" step="0.01" value={p.volume} onChange={e => update({ volume: e.currentTarget.valueAsNumber })} />
          </label>
        </div>
        <label className="relay-field">Server address<input className="field" placeholder="/ws or wss://your-server" value={p.serverUrl} maxLength={512}
          onChange={e => update({ serverUrl: e.currentTarget.value })} /></label>
        <h3>Local records</h3>
        <dl><div><dt>Best rally</dt><dd>{data.best}</dd></div>
          {difficulties.map(d => <div key={d}><dt>{d}</dt><dd>{data.results[d][0]} W · {data.results[d][1]} L</dd></div>)}
        </dl>
        <button className="quiet" onClick={reset}>Reset records</button>
        <h3>Achievements · {progress.earned.length} / {Object.keys(achievements).length}</h3>
        <ul className="badges">{Object.entries(achievements).map(([key, value]) => <li key={key}
          data-earned={progress.earned.some(b => b === key)}>{value}</li>)}</ul>
        <ActivityChart />
      </>}
    </motion.aside>
  </motion.div>
}
