import { lazy, useCallback, useEffect, useReducer, useState } from 'react'
import type { PointerEvent } from 'react'
import { AnimatePresence, MotionConfig, useReducedMotion } from 'framer-motion'
import { CircleHelp, MousePointer2, Settings, Volume2, VolumeX } from 'lucide-react'
import { StudioSession } from './session'
import { touchOffset } from './core/input'
import { useMouseCapture } from './core/mouseCapture'
import { FullscreenButton, toggleFullscreen } from './components/FullscreenButton'
import { StatsOverlay } from './components/StatsOverlay'
import { dailyDrill } from './storage/progression'
import { defaultPlan, type WorkoutPlan } from './core/workout'
import { OnlineModal, NetworkNotice } from './components/OnlineModal'
import { AnalysisActions } from './components/AnalysisActions'
import { ReplayOverlay } from './components/ReplayOverlay'
import { CoachPanel } from './components/CoachPanel'
import { GhostPanel } from './components/GhostPanel'
import type { Ghost } from './core/ghost'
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

const PhonePairModal = lazy(() => import('./components/PhonePairModal').then(m => ({ default: m.PhonePairModal })))

export default function App() {
  const reduced = !!useReducedMotion()
  const [settings, setSettings] = useState(readSettings)
  const [drawer, showDrawer] = useState<'settings' | 'help' | 'motion' | 'drills' | 'coach' | 'ghosts' | 'phone' | 'hybrid' | 'online' | 'onlineCamera' | null>(
    location.hash.startsWith('#ghost=') ? 'ghosts' : location.hash.startsWith('#room=') ? 'online' : null)
  const [challenge, setChallenge] = useState<Ghost>()
  const [plan, setPlan] = useState<WorkoutPlan>()
  const [lost, setLost] = useState(false)
  const [, redraw] = useReducer(n => n + 1, 0)
  const [session] = useState(() => new StudioSession(redraw))
  const { game, input, audio, impacts, motion } = session
  const s = game.state
  const capture = useMouseCapture(game, input, settings.mouseCapture, !!drawer || lost || !!game.playback, settings.sensitivity)
  const activeMotion = !!motion.input && !s.demo
  const analysis = game.shots.shots.length ? game.shots : session.analysis
  const actions = { session, coach: () => showDrawer('coach'), ghosts: () => showDrawer('ghosts') }
  const closeDrawer = () => {
    if (drawer === 'online' || drawer === 'onlineCamera') {
      session.exit()
      if (location.hash.startsWith('#room=')) history.replaceState(null, '', location.pathname + location.search)
    }
    if (drawer === 'ghosts' && location.hash.startsWith('#ghost=')) history.replaceState(null, '', location.pathname + location.search)
    if (drawer === 'motion' || drawer === 'hybrid') motion.stop()
    if (drawer === 'phone' || drawer === 'hybrid') session.unpair()
    showDrawer(null)
  }
  const update = (patch: Partial<Preferences>) => {
    if (patch.sound === true) { audio.setMuted(false); audio.unlock() }
    if (patch.pace !== undefined) s.config.pace = patch.pace
    setSettings(old => ({ ...old, ...patch }))
  }
  const setup = (next?: WorkoutPlan, ghost?: Ghost) => { audio.unlock(); setPlan(next); setChallenge(ghost); showDrawer('motion') }
  const race = (ghost: Ghost, camera: boolean) => {
    const drill: WorkoutPlan | undefined = ghost.mode === 'HIIT' ? { ...defaultPlan, mode: 'HIIT Drills', rounds: ghost.rounds, interval: ghost.interval } : undefined
    session.exit()
    closeDrawer()
    if (camera) setup(drill, ghost)
    else { session.start({ ...settings, mode: 'rally' }, input, 'pointer', drill, ghost); capture.request() }
  }
  const daily = () => {
    const challenge = dailyDrill()
    if (challenge.id === 'hiit') return setup({ ...defaultPlan, mode: 'HIIT Drills', rounds: 3 })
    const next: Preferences = challenge.id === 'club' ? { ...settings, mode: 'match', style: 'Chopper', difficulty: 'Club' } : { ...settings, mode: 'rally' }
    setSettings(next); showDrawer(null); session.start(next); capture.request()
  }
  const start = () => { if (game.network) session.online.ready(); else session.rematch(settings); capture.request() }
  const exit = () => {
    session.exit(); showDrawer(null)
    if (location.hash.startsWith('#room=')) history.replaceState(null, '', location.pathname + location.search)
  }
  const pause = () => {
    if (game.network) return
    input.reset()
    if (s.paused) { game.resume(); capture.request() }
    else { capture.release(); game.pause() }
  }
  const openSettings = () => { game.pause(); input.reset(); showDrawer('settings') }
  const blur = useCallback(() => { input.reset(); game.pause() }, [input, game])
  const onLoss = useCallback(() => { blur(); setLost(true) }, [blur])
  const onRestore = useCallback(() => setLost(false), [])
  useEffect(() => {
    save('settings', settings)
    audio.setVolume(settings.volume)
    audio.setMuted(!settings.sound)
    motion.debug = settings.motionDebug
    motion.forgiveness = settings.forgiveness
  }, [settings, audio])
  useEffect(() => () => session.dispose(), [session])
  useEffect(() => { if (game.network && drawer === 'online') showDrawer(null) }, [game.network, drawer])
  useEffect(() => {
    const changed = () => {
      if (game.network) return
      if (location.hash.startsWith('#ghost=')) { game.pause(); showDrawer('ghosts') }
      if (location.hash.startsWith('#room=') && game.state.demo) showDrawer('online')
    }
    window.addEventListener('hashchange', changed)
    return () => window.removeEventListener('hashchange', changed)
  }, [game])
  useEffect(() => {
    const visibility = () => { if (document.hidden) blur() }
    window.addEventListener('blur', blur)
    document.addEventListener('visibilitychange', visibility)
    return () => { window.removeEventListener('blur', blur); document.removeEventListener('visibilitychange', visibility) }
  }, [blur])
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || lost) return
      if (e.target instanceof Element && e.target.closest('input,textarea,select,[contenteditable]')) return
      if (e.code === 'KeyF') { e.preventDefault(); void toggleFullscreen().catch(() => {}); return }
      if (game.playback) {
        if (e.code === 'Escape') game.watch()
        return
      }
      if (drawer) {
        if (e.code === 'Escape') closeDrawer()
        return
      }
      audio.unlock()
      if (e.code === 'KeyM') update({ sound: !settings.sound })
      if (s.demo) return
      if (e.code === 'KeyR' && (!game.network || s.phase === 'gameover')) start()
      if ((e.code === 'KeyP' || e.code === 'Escape' && !s.paused && !document.pointerLockElement) && s.phase !== 'gameover') pause()
      if (e.code === 'Space') {
        if (e.target instanceof HTMLButtonElement && e.target.matches(':focus-visible')) return
        e.preventDefault()
        if (s.phase === 'gameover') start()
        else { game.serve(); capture.request() }
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  const point = (e: PointerEvent<HTMLDivElement>) => {
    if (!e.isPrimary || game.playback || drawer || s.paused || lost || s.phase === 'gameover') return
    if (e.target instanceof Element && e.target.closest('[data-controls],button')) return
    const w = window.innerWidth, h = window.innerHeight
    const touch = e.pointerType === 'touch'
    if (document.pointerLockElement) {
      if (e.type === 'pointerdown') { input.press(true); game.serve() }
      return
    }
    const x = s.demo ? clamp((e.clientX / w - 0.72) * 1.3, -0.55, 0.4) : (e.clientX - w / 2) / Math.min(w * 0.5, h * 0.64)
    const y = ((h * 0.67 - e.clientY + (touch ? touchOffset(h) : 0)) / h) * 0.82
    if (!game.motion) input.move(clamp(x * settings.sensitivity, -1.1, 1.1), clamp(y * settings.sensitivity, -0.23, 0.44), e.timeStamp)
    if (e.type === 'pointerdown') {
      e.currentTarget.setPointerCapture(e.pointerId)
      input.press(true)
      if (s.demo) game.preview()
      else game.serve()
      if (!touch) capture.request()
    } else if (s.demo && e.clientX / w > 0.46 && Math.abs(e.movementX) + Math.abs(e.movementY) > 4) game.preview()
  }
  return <MotionConfig reducedMotion="user">
    <div className={'app ' + (game.view.demo ? 'home' : 'playing')} onPointerDown={e => { audio.unlock(); point(e) }}
      onPointerMove={point} onPointerUp={() => input.press(false)} onPointerCancel={() => input.reset()}>
      <TableScene telemetry={session.telemetry} game={game} motionSession={motion} preferences={game.playback ? { ...settings, camera: 'Broadcast Side' } : activeMotion ? { ...settings, camera: settings.motionCamera } : settings} reduced={reduced} impacts={impacts} onLoss={onLoss} onRestore={onRestore} />
      <div className="shade" />
      <div className="interface" inert={!!drawer || lost}>
        {s.demo && !game.playback && <header className="bar">
          <Brand />
          <div className="actions" data-controls>
            <FullscreenButton />
            <button className="guide" aria-label="How to play" onClick={() => showDrawer('help')}><CircleHelp /> <span>How to play</span></button>
            <IconButton label={settings.sound ? 'Mute sound' : 'Enable sound'} pressed={settings.sound} onClick={() => update({ sound: !settings.sound })}>
              {settings.sound ? <Volume2 /> : <VolumeX />}
            </IconButton>
            <IconButton label="Paddle cursor" pressed={settings.cursor} onClick={() => update({ cursor: !settings.cursor })}><MousePointer2 fill={settings.cursor ? 'currentColor' : 'none'} /></IconButton>
            <IconButton label="Settings" onClick={openSettings}><Settings /></IconButton>
          </div>
        </header>}
        <AnimatePresence>
          {game.playback ? <ReplayOverlay key="replay" player={game.playback} refresh={redraw} close={() => game.watch()} /> :
          s.demo ? <LandingOverlay key="landing" settings={settings} update={update} start={start} workout={() => setup()} drills={() => showDrawer('drills')} phone={() => showDrawer('online')} /> :
            s.phase === 'gameover' ? <MatchSummary key="summary" {...actions} state={s} rematch={start} exit={exit} /> :
            <GameHud key="hud" {...actions} state={s} pause={pause} rematch={start} exit={exit} settings={openSettings} summary={() => game.finish()} panel={!!drawer} />}
        </AnimatePresence>
      </div>
      <AnimatePresence>{(drawer === 'settings' || drawer === 'help') && <SettingsDrawer help={drawer === 'help'} settings={settings}
        motion={activeMotion} update={update} data={session.records} progress={session.progress} reset={() => {
          session.records = emptyRecords(); save('records', session.records); redraw()
        }} close={closeDrawer} />}</AnimatePresence>
      {drawer === 'online' && !game.network && <OnlineModal session={session} close={closeDrawer} server={settings.serverUrl}
        save={serverUrl => update({ serverUrl })} motion={() => showDrawer('onlineCamera')} phone={() => { motion.stop(); showDrawer('phone') }} />}
      {game.network && !session.online.connected && session.online.room?.stage !== 'finished' && <NetworkNotice session={session} leave={exit} />}
      {drawer === 'onlineCamera' && <CalibrationView online motion={motion} pace={0.78} setPace={() => {}}
        close={closeDrawer} play={() => { session.selectOnline('motion'); showDrawer('online') }}
        mouse={() => { session.selectOnline('pointer'); showDrawer('online') }} />}
      {drawer === 'phone' && <PhonePairModal online={() => { session.selectOnline('phone'); showDrawer('online') }} session={session} server={settings.serverUrl} save={serverUrl => update({ serverUrl })} close={closeDrawer}
        play={hybrid => {
          audio.unlock()
          if (hybrid) showDrawer('hybrid')
          else { showDrawer(null); session.start(settings, session.phone, 'phone') }
        }} />}
      {drawer === 'hybrid' && <CalibrationView hybrid motion={motion} pace={settings.pace} setPace={pace => update({ pace })}
        close={closeDrawer} play={provider => {
          session.phone.footwork = provider; showDrawer(null); session.start(settings, session.phone, 'phone')
        }} mouse={() => { closeDrawer(); session.start(settings) }} />}
      {drawer === 'drills' && <DrillsPanel progress={session.progress} daily={daily} close={closeDrawer}
        practice={() => setup({ ...defaultPlan, mode: 'Ball Machine' })}>
        <AnalysisActions {...actions} hide={closeDrawer} />
        {!analysis && <p>Finish a point to unlock the shot map, instant replay and coaching.</p>}
      </DrillsPanel>}
      {drawer === 'coach' && analysis && <CoachPanel data={analysis} close={closeDrawer} train={next => {
        closeDrawer(); session.train(settings, next)
      }} />}
      {drawer === 'ghosts' && <GhostPanel close={closeDrawer} current={session.best} play={race} />}
      {drawer === 'motion' && <CalibrationView challenge={challenge} initial={plan} motion={motion} pace={settings.pace} setPace={pace => update({ pace })}
        close={closeDrawer} play={(provider, plan) => { showDrawer(null); session.start(challenge ? { ...settings, mode: 'rally' } : settings, provider, 'motion', plan, challenge) }}
        mouse={plan => { showDrawer(null); session.start(challenge ? { ...settings, mode: 'rally' } : settings, input, 'pointer', plan, challenge) }} />}
      {activeMotion && !drawer && !game.playback && <TouchCursor motion={motion} />}
      {lost && <Recovery lost />}
      {settings.stats && <StatsOverlay session={session} />}
      {!s.demo && !s.paused && capture.message && <div className="capture-hint" role="status">{capture.message}</div>}
      <PaddleCursor enabled={(settings.cursor || capture.locked) && !lost && !drawer && !s.paused && s.phase !== 'gameover'} color={settings.color} />
    </div>
  </MotionConfig>
}
