import { useLayoutEffect, useRef } from 'react'
import { clamp } from '../core/constants'
import type { MotionSession } from '../vision/motionSession'
import type { Action } from './ui'

function cursor(motion: MotionSession) {
  if (motion.demo || !motion.tracked) return
  return { x: innerWidth * motion.navigation.x, y: innerHeight * motion.navigation.y }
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
      const on = p && !button.current.closest('[inert]') && p.x >= rect.left - 18 && p.x <= rect.right + 18 && p.y >= rect.top - 6 && p.y <= rect.bottom + 6
      if (!on) { since = 0; latched = false; arc.current.style.strokeDashoffset = '100'; return }
      if (!since) since = performance.now()
      const amount = clamp((performance.now() - since) / 800, 0, 1)
      arc.current.style.strokeDashoffset = String(100 - amount * 100)
      if (amount === 1 && !latched) { latched = true; run.current() }
    }, 40)
    return () => clearInterval(timer)
  }, [motion, label])
  return <button ref={button} className="dwell" onClick={action} title="Hover the hand ring for 0.8 seconds">
    <svg viewBox="0 0 40 40" aria-hidden><circle cx="20" cy="20" r="17" /><circle ref={arc} cx="20" cy="20" r="17" pathLength="100" strokeDasharray="100" strokeDashoffset="100" /></svg>{label}
  </button>
}
