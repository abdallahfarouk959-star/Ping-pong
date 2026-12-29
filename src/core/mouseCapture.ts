import { useCallback, useEffect, useRef, useState } from 'react'
import type { GameEngine } from './engine'
import type { PointerInputProvider } from './input'
import { clamp } from './constants'

export function relativePaddle(x: number, y: number, dx: number, dy: number, width: number, height: number, sensitivity: number) {
  return {
    x: clamp(x + dx / Math.min(width * 0.5, height * 0.64) * sensitivity, -1.1, 1.1),
    y: clamp(y - dy / height * 0.82 * sensitivity, -0.23, 0.44),
  }
}

export function useMouseCapture(game: GameEngine, input: PointerInputProvider, enabled: boolean, blocked: boolean, sensitivity: number) {
  const [locked, setLocked] = useState(false)
  const [message, setMessage] = useState('')
  const intentional = useRef(false)
  const pending = useRef(false)
  const requested = useRef(false)
  const ours = useRef(false)
  const playable = () => !game.state.demo && !game.state.paused && game.state.phase !== 'gameover' && !game.motion && game.state.config.input !== 'phone'
  const release = useCallback(() => {
    if (ours.current || document.pointerLockElement) { intentional.current = true; document.exitPointerLock?.() }
  }, [])
  const request = () => {
    if (!enabled || blocked || !playable() || document.pointerLockElement || pending.current || !matchMedia('(pointer:fine)').matches) return
    const canvas = document.querySelector<HTMLCanvasElement>('.world canvas')
    if (!canvas?.requestPointerLock) { setMessage('Mouse capture unavailable. Try fullscreen (F) or Free Cursor in Settings.'); return }
    intentional.current = false
    requested.current = true
    pending.current = true
    try {
      const result = canvas.requestPointerLock()
      if (result) void result.catch(() => { requested.current = false; setMessage('Click the table to capture the mouse.') }).finally(() => { pending.current = false })
    } catch { pending.current = requested.current = false; setMessage('Click the table to capture the mouse.') }
  }
  useEffect(() => {
    const change = () => {
      const next = document.pointerLockElement instanceof HTMLCanvasElement
      if ((ours.current || requested.current) && !next) {
        input.reset()
        if (!intentional.current) game.pause()
      }
      ours.current = next
      requested.current = false
      intentional.current = false
      pending.current = false
      setLocked(next)
      if (next) setMessage('')
    }
    const error = () => { pending.current = requested.current = false; setMessage('Click the table to capture the mouse.') }
    const move = (e: MouseEvent) => {
      if (!ours.current || blocked || !playable()) return
      const hand = input.read(0)
      const p = relativePaddle(hand.x, hand.y, e.movementX, e.movementY, innerWidth, innerHeight, sensitivity)
      input.move(p.x, p.y, e.timeStamp)
      window.dispatchEvent(new CustomEvent('velox-cursor', { detail: {
        x: innerWidth / 2 + p.x / sensitivity * Math.min(innerWidth * 0.5, innerHeight * 0.64),
        y: innerHeight * 0.67 - p.y / sensitivity / 0.82 * innerHeight,
      } }))
    }
    document.addEventListener('pointerlockchange', change)
    document.addEventListener('pointerlockerror', error)
    document.addEventListener('mousemove', move)
    return () => {
      document.removeEventListener('pointerlockchange', change)
      document.removeEventListener('pointerlockerror', error)
      document.removeEventListener('mousemove', move)
    }
  })
  useEffect(() => { if (!enabled || blocked || !playable()) release() })
  useEffect(() => release, [release])
  return { locked, message, request, release }
}
