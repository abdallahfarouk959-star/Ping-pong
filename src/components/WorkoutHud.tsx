import { useLayoutEffect, useRef } from 'react'
import type { WorkoutSession, WorkoutStats } from '../core/workout'
import { activity, workoutLog } from '../storage/workoutLog'

export function minutes(seconds: number) {
  return Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0')
}
export function WorkoutHud({ workout: w }: { workout: WorkoutSession }) {
  const seconds = useRef<HTMLSpanElement>(null!)
  const ring = useRef<SVGCircleElement>(null!)
  const count = useRef<HTMLDivElement>(null!)
  useLayoutEffect(() => {
    const draw = () => {
      seconds.current.textContent = w.timed ? String(Math.ceil(w.remaining)) : minutes(w.stats.active)
      ring.current.style.strokeDashoffset = String(100 - 100 * (w.timed ? w.remaining / w.duration : (w.stats.active % 60) / 60))
      count.current.textContent = w.stats.strokes + ' strokes · ' + w.stats.distance.toFixed(1) + ' m'
    }
    draw()
    const timer = window.setInterval(draw, 100)
    return () => clearInterval(timer)
  }, [w])
  return <section className={'workout-hud ' + w.phase}>
    <div className="interval"><svg viewBox="0 0 100 100" aria-hidden><circle cx="50" cy="50" r="46" /><circle ref={ring} cx="50" cy="50" r="46" pathLength="100" strokeDasharray="100" /></svg><span ref={seconds} /></div>
    <b>{w.timed ? (w.phase === 'rest' ? 'Rest' : 'Work') + ' · ' + w.round + '/' + w.rounds : w.plan.mode}</b><div ref={count} />
  </section>
}
export function WorkoutResults({ stats: s }: { stats: WorkoutStats }) {
  return <dl className="results">
    <div><dt>Active time</dt><dd>{minutes(s.active)}</dd></div>
    <div><dt>Strokes · FH / BH</dt><dd>{s.strokes} · {s.forehands} / {s.backhands}</dd></div>
    <div><dt>Est. footwork</dt><dd>{s.distance.toFixed(1)} m</dd></div>
    <div><dt>Peak swing</dt><dd>{s.peak ? s.peak.toFixed(1) + ' km/h' : '—'}</dd></div>
  </dl>
}
export function ActivityChart() {
  const rows = workoutLog(), bars = activity(rows)
  const max = Math.max(60, ...bars.map(b => b.seconds))
  return <div className="activity"><h3>Last 7 days · active time</h3>
    <svg role="img" aria-label="Seven days of workout history" viewBox="0 0 336 95">{bars.map((b, i) => {
      const height = 3 + b.seconds / max * 45
      return <g key={i} transform={'translate(' + (i * 48 + 24) + ',0)'}>
        <rect x="-12" y={68 - height} width="24" height={height} rx="2" fill={b.seconds ? '#e8262d' : '#48515c'} />
        <text y={63 - height}>{b.seconds ? minutes(b.seconds) : ''}</text><text y="88">{b.day}</text>
      </g>
    })}</svg>
    {rows.length ? <details><summary>Session log · {rows.length}</summary>{rows.map((r, i) => <article key={i}>
      <strong>{r.mode} · {new Date(r.at).toLocaleDateString()}</strong><WorkoutResults stats={r} /><small>Longest rally · {r.longest}</small>
    </article>)}</details> : <p>Complete a workout to start your history.</p>}
  </div>
}
