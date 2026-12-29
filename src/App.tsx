import { useCallback, useEffect, useReducer, useState } from 'react'
import type { PointerEvent } from 'react'
import { AnimatePresence, MotionConfig, useReducedMotion } from 'framer-motion'
import { CircleHelp, MousePointer2, Settings, Volume2, VolumeX } from 'lucide-react'
import { StudioSession } from './session'
import { touchOffset } from './core/input'
import { dailyDrill } from './storage/progression'
import { defaultPlan, type WorkoutPlan } from './core/workout'
import { DrillsPanel } from './components/DrillsPanel'
import { CalibrationView } from './components/CalibrationView'
import { TouchCursor } from './components/TouchlessButton'
import { clamp } from './core/constants'
import { emptyRecords, readSettings, save, type Preferences } from './storage/preferences'
import { TableScene } from './scene/TableScene'
import { PaddleCursor } from './components/PaddleCursor'
import { Recovery } from './components/ErrorBoundary'
import { LandingOverlay } from './components/LandingOverlay'
import { GameHud } from './components/GameHud'
import { MatchSummary } from './components/MatchSummary'
import { SettingsDrawer } from './components/SettingsDrawer'
import { Brand, IconButton } from './components/ui'

export default function App() {
  const reduced = !!useReducedMotion()
  const [settings, setSettings] = useState(readSettings)
  const [drawer, showDrawer] = useState<'settings' | 'help' | 'motion' | 'drills' | null>(null)
  const [plan, setPlan] = useState<WorkoutPlan>()
  const [lost, setLost] = useState(false)
  const [, redraw] = useReducer(n => n + 1, 0)
  const [session] = useState(() => new StudioSession(redraw))
  const { game, input, audio, impacts, motion } = session
  const s = game.state
  const activeMotion = !!motion.input && !s.demo
  const closeDrawer = () => {
    if (drawer === 'motion') motion.stop()
    showDrawer(null)
  }
  const update = (patch: Partial<Preferences>) => {
    if (patch.sound === true) { audio.setMuted(false); audio.unlock() }
    if (patch.pace !== undefined) s.config.pace = patch.pace
    setSettings(old => ({ ...old, ...patch }))
  }
  const setup = (next?: WorkoutPlan) => { audio.unlock(); setPlan(next); showDrawer('motion') }
  const daily = () => {
    const challenge = dailyDrill()
    if (challenge.id === 'hiit') return setup({ ...defaultPlan, mode: 'HIIT Drills', rounds: 3 })
    const next: Preferences = challenge.id === 'club' ? { ...settings, mode: 'match', style: 'Chopper', difficulty: 'Club' } : { ...settings, mode: 'rally' }
    setSettings(next); showDrawer(null); session.start(next)
  }
  const start = () => session.rematch(settings)
  const exit = () => session.exit()
  const pause = () => {
    input.reset()
    if (s.paused) game.resume()
    else game.pause()
  }
  const openSettings = () => { game.pause(); input.reset(); showDrawer('settings') }
  const blur = useCallback(() => { input.reset(); game.pause() }, [input, game])
  const onLoss = useCallback(() => { blur(); setLost(true) }, [blur])
  const onRestore = useCallback(() => setLost(false), [])
  useEffect(() => {
    save('settings', settings)
    audio.setVolume(settings.volume)
    audio.setMuted(!settings.sound)
  }, [settings, audio])
  useEffect(() => () => session.dispose(), [session])
  useEffect(() => {
    const visibility = () => { if (document.hidden) blur() }
    window.addEventListener('blur', blur)
    document.addEventListener('visibilitychange', visibility)
    return () => { window.removeEventListener('blur', blur); document.removeEventListener('visibilitychange', visibility) }
  }, [blur])
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || lost) return
      if (drawer) {
        if (e.code === 'Escape') closeDrawer()
        return
      }
      audio.unlock()
      if (e.code === 'KeyM') update({ sound: !settings.sound })
      if (s.demo) return
      if (e.code === 'KeyR') start()
      if ((e.code === 'KeyP' || e.code === 'Escape') && s.phase !== 'gameover') pause()
      if (e.code === 'Space') {
        if (e.target instanceof HTMLButtonElement && e.target.matches(':focus-visible')) return
        e.preventDefault()
        if (s.phase === 'gameover') start()
        else game.serve()
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  const point = (e: PointerEvent<HTMLDivElement>) => {
    if (!e.isPrimary || drawer || s.paused || lost || s.phase === 'gameover') return
    if (e.target instanceof Element && e.target.closest('[data-controls],button')) return
    const w = window.innerWidth, h = window.innerHeight
    const touch = e.pointerType === 'touch'
    const x = s.demo ? clamp((e.clientX / w - 0.72) * 1.3, -0.55, 0.4) : (e.clientX - w / 2) / Math.min(w * 0.5, h * 0.64)
    const y = ((h * 0.67 - e.clientY + (touch ? touchOffset(h) : 0)) / h) * 0.82
    if (!game.motion) input.move(clamp(x * settings.sensitivity, -1.1, 1.1), clamp(y * settings.sensitivity, -0.23, 0.44), e.timeStamp)
    if (e.type === 'pointerdown') {
      e.currentTarget.setPointerCapture(e.pointerId)
      input.press(true)
      if (s.demo) game.preview()
      else game.serve()
    } else if (s.demo && e.clientX / w > 0.46 && Math.abs(e.movementX) + Math.abs(e.movementY) > 4) game.preview()
  }
  return <MotionConfig reducedMotion="user">
    <div className={'app ' + (s.demo ? 'home' : 'playing')} onPointerDown={e => { audio.unlock(); point(e) }}
      onPointerMove={point} onPointerUp={() => input.press(false)} onPointerCancel={() => input.reset()}>
      <TableScene game={game} motionSession={motion} preferences={activeMotion ? { ...settings, camera: settings.motionCamera } : settings} reduced={reduced} impacts={impacts} onLoss={onLoss} onRestore={onRestore} />
      <div className="shade" />
      <div className="interface" inert={!!drawer || lost}>
        {s.demo && <header className="bar">
          <Brand />
          <div className="actions" data-controls>
            <button className="guide" aria-label="How to play" onClick={() => showDrawer('help')}><CircleHelp /> <span>How to play</span></button>
            <IconButton label={settings.sound ? 'Mute sound' : 'Enable sound'} pressed={settings.sound} onClick={() => update({ sound: !settings.sound })}>
              {settings.sound ? <Volume2 /> : <VolumeX />}
            </IconButton>
            <IconButton label="Paddle cursor" pressed={settings.cursor} onClick={() => update({ cursor: !settings.cursor })}><MousePointer2 fill={settings.cursor ? 'currentColor' : 'none'} /></IconButton>
            <IconButton label="Settings" onClick={openSettings}><Settings /></IconButton>
          </div>
        </header>}
        <AnimatePresence>
          {s.demo ? <LandingOverlay key="landing" settings={settings} update={update} start={start} workout={() => setup()} drills={() => showDrawer('drills')} /> :
            s.phase === 'gameover' ? <MatchSummary key="summary" session={session} state={s} rematch={start} exit={exit} /> :
            <GameHud key="hud" session={session} state={s} pause={pause} rematch={start} exit={exit} settings={openSettings} summary={() => game.finish()} panel={!!drawer} />}
        </AnimatePresence>
      </div>
      <AnimatePresence>{(drawer === 'settings' || drawer === 'help') && <SettingsDrawer help={drawer === 'help'} settings={settings}
        motion={activeMotion} update={update} data={session.records} progress={session.progress} reset={() => {
          session.records = emptyRecords(); save('records', session.records); redraw()
        }} close={closeDrawer} />}</AnimatePresence>
      {drawer === 'drills' && <DrillsPanel progress={session.progress} daily={daily} close={closeDrawer}
        practice={() => setup({ ...defaultPlan, mode: 'Ball Machine' })} />}
      {drawer === 'motion' && <CalibrationView initial={plan} motion={motion} pace={settings.pace} setPace={pace => update({ pace })}
        close={closeDrawer} play={(provider, plan) => { showDrawer(null); session.start(settings, provider, 'motion', plan) }}
        mouse={plan => { showDrawer(null); session.start(settings, input, 'pointer', plan) }} />}
      {activeMotion && !drawer && <TouchCursor motion={motion} />}
      {lost && <Recovery lost />}
      <PaddleCursor enabled={settings.cursor && !lost} color={settings.color} />
    </div>
  </MotionConfig>
}
