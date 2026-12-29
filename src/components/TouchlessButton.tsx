import { useLayoutEffect, useRef } from 'react'
import { clamp } from '../core/constants'
import type { MotionSession } from '../vision/motionSession'
import type { Action } from './ui'

function cursor(motion: MotionSession) {
  if (motion.demo || !motion.tracked) return
  const p = motion.frame.points[motion.hand === 'Right' ? 16 : 15]
  if (p) return { x: innerWidth * clamp(0.5 + (p.x - 0.5) * 1.6, 0, 1), y: innerHeight * clamp(0.5 + (p.y - 0.43) * 1.55, 0, 1) }
}
export function TouchCursor({ motion }: { motion: MotionSession }) {
  const dot = useRef<HTMLSpanElement>(null!)
  useLayoutEffect(() => {
    const timer = window.setInterval(() => {
      const pos = cursor(motion)
      dot.current.hidden = !pos
      if (pos) dot.current.style.transform = 'translate3d(' + pos.x + 'px,' + pos.y + 'px,0)'
    }, 33)
    return () => clearInterval(timer)
  }, [motion])
  return <span aria-hidden className="hand-dot" ref={dot} hidden />
}
export function TouchlessButton({ label, action, motion }: { label: string; action: Action; motion: MotionSession }) {
  const button = useRef<HTMLButtonElement>(null!)
  const arc = useRef<SVGCircleElement>(null!)
  const run = useRef(action)
  useLayoutEffect(() => { run.current = action }, [action])
  useLayoutEffect(() => {
    let since = 0, latched = false
    const timer = window.setInterval(() => {
      if (!button.current || !arc.current) return
      const p = cursor(motion), rect = button.current.getBoundingClientRect()
      const on = p && p.x >= rect.left - 12 && p.x <= rect.right + 12 && p.y >= rect.top - 12 && p.y <= rect.bottom + 12
      if (!on) { since = 0; latched = false; arc.current.style.strokeDashoffset = '100'; return }
      if (!since) since = performance.now()
      const amount = clamp((performance.now() - since) / 1200, 0, 1)
      arc.current.style.strokeDashoffset = String(100 - amount * 100)
      if (amount === 1 && !latched) { latched = true; run.current() }
    }, 40)
    return () => clearInterval(timer)
  }, [motion, label])
  return <button className="dwell" onClick={action}>
    <svg viewBox="0 0 40 40" aria-hidden><circle cx="20" cy="20" r="17" /><circle ref={arc} cx="20" cy="20" r="17" pathLength="100" strokeDasharray="100" strokeDashoffset="100" /></svg>{label}
  </button>
}
