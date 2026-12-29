import { useLayoutEffect, useRef } from 'react'
import { Pause, Play, X } from 'lucide-react'
import { replaySpeeds, type ReplayPlayer } from '../core/replay'
import { Choice, IconButton, type Action } from './ui'

export function ReplayOverlay({ player, close, refresh }: { player: ReplayPlayer; close: Action; refresh: Action }) {
  const slider = useRef<HTMLInputElement>(null!)
  const text = useRef<HTMLOutputElement>(null!)
  useLayoutEffect(() => {
    let last = player.playing
    function update() {
      slider.current.value = String(player.time)
      text.current.textContent = player.time.toFixed(1) + ' / ' + player.clip.duration.toFixed(1) + ' s'
      if (last !== player.playing) { last = player.playing; refresh() }
    }
    update()
    const timer = window.setInterval(update, 50)
    return () => clearInterval(timer)
  }, [player, refresh])
  const toggle = () => {
    if (player.time >= player.clip.duration) player.seek(0)
    player.playing = !player.playing
    refresh()
  }
  return <section className="replay-screen" data-controls aria-label="Instant Replay">
    <div className="bar"><div className="eyebrow"><i />Instant Replay · {player.clip.rally} returns</div>
      <IconButton label="Exit replay" onClick={close}><X /></IconButton></div>
    <div className="replay-tools glass">
      <IconButton label={player.playing ? 'Pause replay' : 'Play replay'} onClick={toggle}>{player.playing ? <Pause /> : <Play />}</IconButton>
      <input ref={slider} type="range" aria-label="Scrub replay" min="0" max={player.clip.duration} step="0.001"
        onInput={e => { player.playing = false; player.seek(e.currentTarget.valueAsNumber); refresh() }} />
      <output ref={text} />
      <Choice label="Playback speed" values={replaySpeeds} selected={player.speed} select={speed => { player.speed = speed; refresh() }} render={n => n.toFixed(1) + '×'} />
    </div>
  </section>
}
