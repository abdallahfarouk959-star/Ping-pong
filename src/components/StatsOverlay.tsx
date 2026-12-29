import { useEffect, useRef } from 'react'
import type { StudioSession } from '../session'

export function StatsOverlay({ session }: { session: StudioSession }) {
  const output = useRef<HTMLOutputElement>(null)
  useEffect(() => {
    const draw = () => {
      if (!output.current) return
      const { telemetry, motion, online, game } = session
      output.current.textContent = 'Render ' + telemetry.fps.toFixed(0) + ' FPS · ' + telemetry.milliseconds.toFixed(1) + ' ms' +
        (motion.input ? '\nVision ' + motion.fps + ' FPS · inference ' + motion.inference.toFixed(1) + ' ms' : '') +
        (game.network ? '\nRTT ' + (online.ping ?? '—') + ' ms' : '')
    }
    draw()
    const timer = window.setInterval(draw, 500)
    return () => clearInterval(timer)
  }, [session])
  return <output ref={output} className="stats-overlay" aria-label="Performance stats" />
}
