import { useLayoutEffect, useRef } from 'react'
import { bones, joints } from '../core/poseInput'
import type { MotionSession } from '../vision/motionSession'

export function drawPose(canvas: HTMLCanvasElement, motion: MotionSession, preview = false) {
  const c = canvas.getContext('2d')!
  const { width: w, height: h } = canvas
  c.clearRect(0, 0, w, h)
  if (preview && motion.canvas) c.drawImage(motion.canvas, 0, 0, w, h)
  const points = motion.frame.points
  const ready = preview ? motion.light === 'Good' && motion.inGuide : motion.tracked
  c.strokeStyle = ready ? '#62e9b8' : '#ffe0bb'
  c.fillStyle = '#f8fafc'
  c.lineWidth = 0.009 * w
  c.lineCap = 'round'
  c.lineJoin = 'round'
  if (preview) {
    c.save()
    c.lineWidth = w * 0.006
    c.globalAlpha = 0.8
    c.beginPath()
    c.arc(w * 0.5, h * 0.19, h * 0.088, 0, 2 * Math.PI)
    for (const side of [-1, 1]) {
      c.moveTo(w * 0.5, h * 0.3)
      c.lineTo(w * (0.5 + 0.13 * side), h * 0.32)
      c.lineTo(w * (0.5 + 0.21 * side), h * 0.63)
      c.moveTo(w * (0.5 + 0.11 * side), h * 0.37)
      c.lineTo(w * (0.5 + 0.09 * side), h * 0.68)
      c.lineTo(w * (0.5 + 0.14 * side), h * 0.98)
    }
    c.stroke(); c.restore()
  }
  c.beginPath()
  for (const [a, b] of bones) {
    const p = points[a], q = points[b]
    if (!p || !q) continue
    c.moveTo(p.x * w, p.y * h); c.lineTo(q.x * w, q.y * h)
  }
  c.stroke()
  for (const i of joints) {
    const p = points[i]
    if (!p) continue
    c.beginPath(); c.arc(p.x * w, p.y * h, w * (i === (motion.hand === 'Right' ? 16 : 15) ? 0.019 : 0.01), 0, Math.PI * 2); c.fill()
  }
  if (motion.debug && motion.input) {
    const p = points[motion.hand === 'Right' ? 16 : 15]
    const shoulders = [points[11], points[12]]
    if (shoulders.every(Boolean)) {
      const x = (shoulders[0].x + shoulders[1].x) * w / 2
      c.strokeStyle = '#b9f6ff'; c.setLineDash([4, 4]); c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke(); c.setLineDash([])
    }
    if (p) {
      const { vx, vy } = motion.input.sample
      const x = p.x * w, y = p.y * h, tx = x + vx * w * 0.08, ty = y - vy * h * 0.1
      c.strokeStyle = motion.input.hitWindow ? '#9dffba' : '#b9f6ff'
      c.beginPath(); c.moveTo(x, y); c.lineTo(tx, ty); c.stroke()
      c.beginPath(); c.arc(tx, ty, 3, 0, 2 * Math.PI); c.fill()
    }
  }
}

export function SkeletonPip({ motion }: { motion: MotionSession }) {
  const canvas = useRef<HTMLCanvasElement>(null!)
  const text = useRef<HTMLSpanElement>(null!)
  const status = useRef<HTMLDivElement>(null!)
  const debug = useRef<HTMLOutputElement>(null!)
  useLayoutEffect(() => {
    function draw() {
      drawPose(canvas.current, motion)
      const good = motion.light === 'Good' && motion.tracked
      status.current.dataset.good = String(good)
      status.current.textContent = motion.demo ? 'Simulated' : !motion.tracked ? 'Step into view' : good ? 'Tracking' : motion.light
      text.current.textContent = motion.fps + ' fps · ' + Math.round(motion.inference) + ' ms'
      debug.current.hidden = !motion.debug
      const p = motion.input
      debug.current.textContent = p ? p.stroke + ' · ' + Math.round(p.confidence * 100) + '% confidence\n' +
        'v ' + p.sample.vx.toFixed(2) + ', ' + p.sample.vy.toFixed(2) + '\n' + (p.hitWindow ? 'SWING HIT WINDOW' : 'Swing ready') : ''
    }
    draw()
    const timer = window.setInterval(draw, 65)
    return () => clearInterval(timer)
  }, [motion])
  return <div className="pip glass"><div ref={status} /><canvas ref={canvas} width="192" height="144" /><span ref={text} /><output ref={debug} hidden /></div>
}
