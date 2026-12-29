import { useEffect, useRef } from 'react'
import { RUBBER, clamp } from '../core/constants'
import type { Colorway } from '../core/types'

export function PaddleCursor({ enabled, color }: { enabled: boolean; color: Colorway }) {
  const paddle = useRef<SVGSVGElement>(null)
  const dot = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    if (!enabled || !matchMedia('(pointer:fine)').matches) return
    const el = paddle.current!, point = dot.current!
    const root = document.documentElement
    let frame = 0, x = 0, y = 0, px = 0, py = 0, down = false, visible = false
    const hide = () => {
      root.classList.remove('custom-pointer')
      visible = false
      down = false
      cancelAnimationFrame(frame)
    }
    const animate = () => {
      const dx = x - px, dy = y - py
      px += dx * 0.57
      py += dy * 0.57
      const rotation = -35 + clamp(dx * 0.75, -27, 27)
      el.style.transform = 'translate3d(' + px + 'px,' + py + 'px,0) rotate(' + rotation + 'deg) skewY(' + clamp(dy, -16, 16) + 'deg) scale(' + (down ? 0.86 : 1) + ')'
      frame = requestAnimationFrame(animate)
    }
    const move = (e: PointerEvent) => {
      if (document.pointerLockElement) return
      if (e.pointerType !== 'mouse' || (e.target instanceof Element && e.target.closest('input,textarea,[contenteditable]'))) return hide()
      x = e.clientX; y = e.clientY
      point.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0)'
      if (!visible) {
        visible = true; px = x; py = y
        root.classList.add('custom-pointer')
        animate()
      }
    }
    const press = () => { down = true }
    const virtual = (e: Event) => {
      const detail: unknown = (e as CustomEvent<unknown>).detail
      if (!detail || typeof detail !== 'object' || !('x' in detail) || !('y' in detail) || typeof detail.x !== 'number' || typeof detail.y !== 'number') return
      x = clamp(detail.x, 12, innerWidth - 12); y = clamp(detail.y, 12, innerHeight - 12)
      point.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0)'
      if (!visible) { visible = true; px = x; py = y; root.classList.add('custom-pointer'); animate() }
    }
    const release = () => { down = false }
    window.addEventListener('pointermove', move)
    window.addEventListener('velox-cursor', virtual)
    window.addEventListener('pointerdown', press)
    window.addEventListener('pointerup', release)
    window.addEventListener('blur', hide)
    root.addEventListener('pointerleave', hide)
    return () => {
      hide()
      window.removeEventListener('pointermove', move)
      window.removeEventListener('velox-cursor', virtual)
      window.removeEventListener('pointerdown', press)
      window.removeEventListener('pointerup', release)
      window.removeEventListener('blur', hide)
      root.removeEventListener('pointerleave', hide)
    }
  }, [enabled])
  if (!enabled) return null
  return <div className="paddle-cursor" aria-hidden>
    <svg ref={paddle} viewBox="0 0 40 66">
      <defs>
        <linearGradient id="lens"><stop stopColor="#777" /><stop offset=".55" stopColor="#fff" /><stop offset="1" stopColor="#888" /></linearGradient>
        <linearGradient id="shine" x2=".4" y2="1"><stop stopColor="white" stopOpacity=".2"/><stop offset=".68" stopOpacity="0"/><stop offset="1" stopOpacity=".28"/></linearGradient>
      </defs>
      <path d="M8 34H32Q23 39 24 47H16Q17 39 8 34" fill="#c6986e" stroke="#77442c" />
      <path d="M16 43H24L25.2 63Q20 66 14.8 63Z" fill="#b81e24" stroke="#e0c8a8" strokeWidth=".9" />
      <path d="M16 43H24V54L20 58L16 54Z" fill="#6f4c38" />
      <path d="M16 43H24V47L20 51L16 47Z" fill="#1d1e21" />
      <path d="M16 47L20 51L24 47M19 51V57M21 51V57" fill="none" stroke="#eae6df" strokeWidth=".7" />
      <ellipse cx="20" cy="58" rx="1.9" ry="4" fill="url(#lens)" />
      <path d="M10 37C-7 26 1 2 20 2S47 26 30 37Z" fill={RUBBER[color]} stroke="#121315" strokeWidth="2" />
      <path d="M10 36C-7 25 1 1 20 1S47 25 30 36Z" fill="url(#shine)" stroke="#ffffff60" strokeWidth=".75" />
    </svg><span ref={dot} />
  </div>
}
