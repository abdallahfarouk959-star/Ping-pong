import type { ReactNode } from 'react'
import { motion } from 'framer-motion'
import { ArrowRight, X } from 'lucide-react'
import { GAME_BRAND } from '../core/constants'

export const spring = { type: 'spring', stiffness: 380, damping: 32, mass: 0.9 } as const
export const ease = [0.22, 1, 0.36, 1] as const
export type Action = () => void
export function Brand() {
  return <div className="brand" aria-label={GAME_BRAND}>
    <svg viewBox="0 0 55 36" aria-hidden><path fill="currentColor" d="M0 0h12l9 23L35 0h7L21 35h-7zm25 35L46 0h8L32 35z" /></svg>
    <span>{GAME_BRAND}</span>
  </div>
}
export function IconButton({ label, onClick, children, pressed }: {
  label: string; onClick: Action; children: ReactNode; pressed?: boolean
}) {
  return <motion.button className="icon-btn" aria-label={label} title={label} aria-pressed={pressed}
    whileTap={{ scale: 0.93 }} transition={spring} onClick={onClick}>{children}</motion.button>
}
export function Choice<T extends string | number>({ label, values, selected, select, render, disabled }: {
  label: string; values: readonly T[]; selected: T; select: (v: T) => void; render?: (v: T) => ReactNode; disabled?: boolean
}) {
  return <div className="choice" role="group" aria-label={label}>
    {values.map(v => <button key={v} aria-pressed={selected === v} disabled={disabled} onClick={() => select(v)}>
      {render ? render(v) : v}
    </button>)}
  </div>
}
export function Primary({ children, action }: { children: ReactNode; action: Action }) {
  return <motion.button className="primary" whileTap={{ scale: 0.98 }} transition={spring} onClick={action}>
    {children}<ArrowRight size={20} strokeWidth={2.2} />
  </motion.button>
}
export function Close({ close }: { close: Action }) {
  return <IconButton label="Close" onClick={close}><X /></IconButton>
}
