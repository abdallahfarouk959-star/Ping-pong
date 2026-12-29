import { useLayoutEffect, useRef, useState } from 'react'
import { Camera, Play } from 'lucide-react'
import { ghostLabel, type Ghost } from '../core/ghost'
import type { Hand } from '../core/types'
import type { PoseInputProvider } from '../core/poseInput'
import { defaultPlan, drills, intervals, workouts, type Workout, type WorkoutPlan } from '../core/workout'
import type { MotionSession } from '../vision/motionSession'
import type { Action } from './ui'
import { Choice, Close } from './ui'
import { ActivityChart } from './WorkoutHud'
import { drawPose } from './SkeletonPip'

interface Props {
  motion: MotionSession
  pace: number
  setPace: (value: number) => void
  play: (input: PoseInputProvider, plan?: WorkoutPlan) => void
  mouse: (plan?: WorkoutPlan) => void
  close: Action
  initial?: WorkoutPlan
  hybrid?: boolean
  online?: boolean
  challenge?: Ghost
}
function Guide({ motion }: { motion: MotionSession }) {
  const canvas = useRef<HTMLCanvasElement>(null!)
  const status = useRef<HTMLParagraphElement>(null!)
  const meter = useRef<HTMLProgressElement>(null!)
  useLayoutEffect(() => {
    const draw = () => {
      drawPose(canvas.current, motion, true)
      const { text, value } = motion.progress
      const calibrated = motion.calibrated
      status.current.textContent = value < 1 ? text + (value > 0 ? ' · ' + Math.round(value * 100) + '%' : '') :
        motion.light !== 'Good' ? motion.light + ' · Face a soft light' : !motion.inGuide ? 'Show shoulders, arms and hips' :
          'Hold still · ' + Math.ceil(5 * (1 - calibrated))
      meter.current.value = value < 1 ? value : calibrated
    }
    draw()
    const timer = window.setInterval(draw, 50)
    return () => clearInterval(timer)
  }, [motion])
  return <div className="camera-guide"><canvas ref={canvas} width="640" height="480" />
    <p role="status" ref={status} /><progress ref={meter} max="1" aria-label="Camera setup" /></div>
}
export function CalibrationView({ motion, pace, setPace, play, mouse, close, initial, hybrid, online, challenge }: Props) {
  const [mode, select] = useState<Workout | 'Quick Match'>(hybrid || online || challenge?.mode === 'Rally' ? 'Quick Match' : initial?.mode ?? 'Cardio Rally')
  const [plan, configure] = useState(initial ?? defaultPlan)
  const [hand, setHand] = useState<Hand | null>(null)
  const [demo, simulate] = useState(false)
  const [started, begin] = useState(false)
  const workout: WorkoutPlan | undefined = mode === 'Quick Match' ? undefined : { ...plan, mode, hand: hand ?? 'Right' }
  const start = () => {
    if (!hand) return
    begin(true)
    motion.start(hand, demo, provider => play(provider, workout))
  }
  const working = started && !motion.error
  return <div className="scrim setup-scrim" data-controls>
    <section role="dialog" aria-modal="true" aria-label="Motion setup" className="modal motion-setup glass">
      <header><div><div className="eyebrow"><i />{hybrid ? 'Hybrid' : 'Motion Workout'}</div>
        <h2>{working ? 'Find your stance' : hybrid ? 'Track your footwork' : 'Choose your session'}</h2></div><Close close={close} /></header>
      <p className="safety">Stand 1.8–2.5 m back. Clear 2 m on each side. Watch for chairs, ceiling fans and the screen.</p>
      {working ? <Guide motion={motion} /> : <>
        {challenge && <strong>Ghost · {ghostLabel(challenge)}</strong>}
        {!online && !hybrid && !challenge && <Choice label="Workout" values={[...workouts, 'Quick Match'] as const} selected={mode} select={select} />}
        {mode === 'Ball Machine' && <label className="select-label">Target drill<select value={plan.target ? 'Coach target' : plan.drill}
          onChange={e => { const drill = drills.find(d => d === e.currentTarget.value); if (drill) configure({ ...plan, drill, target: undefined }) }}>
          {plan.target && <option>Coach target</option>}{drills.map(d => <option key={d}>{d}</option>)}
        </select></label>}
        {!challenge && mode === 'HIIT Drills' && <div className="interval-config"><Choice label="Work and rest seconds" values={intervals} selected={plan.interval}
          select={interval => configure({ ...plan, interval })} />
          <select aria-label="Rounds" value={plan.rounds} onChange={e => configure({ ...plan, rounds: Number(e.currentTarget.value) })}>
            {[3,4,5,6,7,8].map(n => <option key={n} value={n}>{n} rounds</option>)}</select></div>}
        <div className="select-label">Dominant hand<div className="choice" role="group" aria-label="Dominant hand">
          {(['Right', 'Left'] as const).map(h => <button key={h} aria-pressed={h === hand} onClick={() => setHand(h)}>{h}</button>)}</div></div>
        {!online && <label className="slider">Game pace <output>{pace.toFixed(2)}×</output>
          <input type="range" min="0.6" max="1" step="0.01" value={pace} onChange={e => setPace(e.currentTarget.valueAsNumber)} />
        </label>}
        {!online && !hybrid && <button className="toggle" role="switch" aria-checked={demo} onClick={() => simulate(!demo)}>Demo Pose Simulation<i /></button>}
        {motion.error && <p role="alert">{motion.error}</p>}
        <p>{demo ? 'Watch simulated footwork and swings. Demo results stay out of your history.' : 'Camera frames stay on this device. First use downloads about 20 MB. Hold still for 5 seconds to calibrate.'}</p>
        <button disabled={!hand} className="primary" onClick={start}>{demo ? <Play /> : <Camera />}
          {!hand ? 'Select your hand' : demo ? 'Start demo' : motion.error ? 'Retry camera' : 'Enable camera'}</button>
      </>}
      <button className="secondary" onClick={() => mouse(workout)}>Play with Mouse/Touch</button>
      {!started && !hybrid && !online && <ActivityChart />}
    </section>
  </div>
}
