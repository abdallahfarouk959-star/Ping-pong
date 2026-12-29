import { decodeGhost, encodeGhost, ghostScore, type Ghost } from '../core/ghost'
import type { ShotMark } from '../core/coach'
import type { Hand } from '../core/types'

export function bestGhost(mode: Ghost['mode']) {
  try { return decodeGhost(localStorage.getItem('velox-ghost-' + mode) ?? '') } catch { return }
}
export function saveBest(ghost: Ghost) {
  const previous = bestGhost(ghost.mode)
  if (previous && ghostScore(previous) >= ghostScore(ghost)) return previous
  try { localStorage.setItem('velox-ghost-' + ghost.mode, encodeGhost(ghost)) } catch { /* In-memory sharing still works. */ }
  return ghost
}
export interface Analysis { hand: Hand; shots: ShotMark[] }
const key = 'velox-analysis-v2'
export function lastAnalysis(): Analysis | undefined {
  try {
    const row: Analysis = JSON.parse(localStorage.getItem(key) ?? 'null')
    if (row && (row.hand === 'Right' || row.hand === 'Left') && Array.isArray(row.shots) && row.shots.length <= 1500 &&
      row.shots.every(s => s && ['winner','miss','landing','error'].includes(s.mark) && (s.side === 'player' || s.side === 'ai') &&
        [s.x, s.z, s.time, s.speed, s.point].every(Number.isFinite) && Math.abs(s.x) <= 3 && Math.abs(s.z) <= 3)) return row
  } catch { /* A previous session may not exist. */ }
}
export function saveAnalysis(data: Analysis) {
  try { localStorage.setItem(key, JSON.stringify(data)) } catch { /* Current session remains in memory. */ }
}
