import { useCallback, useEffect, useReducer, useState } from 'react'
import type { PointerEvent } from 'react'
import { AnimatePresence, MotionConfig, useReducedMotion } from 'framer-motion'
import { CircleHelp, MousePointer2, Settings, Volume2, VolumeX } from 'lucide-react'
import { GameEngine } from './core/engine'
import { PointerInputProvider, touchOffset } from './core/input'
import { clamp } from './core/constants'
import { SoundEngine } from './audio/soundEngine'
import { emptyRecords, readRecords, readSettings, record, save, type Preferences } from './storage/preferences'
import { TableScene } from './scene/TableScene'
import { Impacts } from './scene/Effects'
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
  const [data, setData] = useState(readRecords)
  const [drawer, showDrawer] = useState<'settings' | 'help' | null>(null)
  const [lost, setLost] = useState(false)
  const [, redraw] = useReducer(n => n + 1, 0)
  const [{ game, input, audio, impacts }] = useState(() => {
    const input = new PointerInputProvider(), audio = new SoundEngine(), impacts = new Impacts()
    const game = new GameEngine(input, event => {
      if (event.kind === 'change' || event.kind === 'finish') {
        if (event.kind === 'finish' || game.state.phase === 'freeze') {
          const s = game.state
          setData(prev => record(prev, s, event.kind === 'finish'))
        }
        redraw()
      } else if ('speed' in event) {
        impacts.hit(event)
        if (!game.state.demo || event.kind === 'paddle' || event.kind === 'table') audio.play(event)
      }
    })
    return { game, input, audio, impacts }
  })
  const s = game.state
  const update = (patch: Partial<Preferences>) => {
    if (patch.sound === true) { audio.setMuted(false); audio.unlock() }
    setSettings(old => ({ ...old, ...patch }))
  }
  const start = () => {
    audio.unlock(); input.reset(); input.move(0, 0, 0); impacts.reset()
    game.start({ mode: settings.mode, difficulty: settings.difficulty, color: settings.color, length: settings.length })
  }
  const exit = () => {
    input.reset(); input.move(0, 0, 0); impacts.reset(); game.landing()
  }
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
  useEffect(() => save('records', data), [data])
  useEffect(() => () => audio.dispose(), [audio])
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
        if (e.code === 'Escape') showDrawer(null)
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
    input.move(clamp(x * settings.sensitivity, -1.1, 1.1), clamp(y * settings.sensitivity, -0.23, 0.44), e.timeStamp)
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
      <TableScene game={game} preferences={settings} reduced={reduced} impacts={impacts} onLoss={onLoss} onRestore={onRestore} />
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
          {s.demo ? <LandingOverlay key="landing" settings={settings} update={update} start={start} /> :
            s.phase === 'gameover' ? <MatchSummary key="summary" state={s} rematch={start} exit={exit} /> :
            <GameHud key="hud" state={s} pause={pause} rematch={start} exit={exit} settings={openSettings} summary={() => game.finish()} panel={!!drawer} />}
        </AnimatePresence>
      </div>
      <AnimatePresence>{drawer && <SettingsDrawer help={drawer === 'help'} settings={settings} update={update} data={data}
        reset={() => setData(emptyRecords())} close={() => showDrawer(null)} />}</AnimatePresence>
      {lost && <Recovery lost />}
      <PaddleCursor enabled={settings.cursor && !lost} color={settings.color} />
    </div>
  </MotionConfig>
}
