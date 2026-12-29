import { ChartScatter, Ghost, RotateCcw } from 'lucide-react'
import type { StudioSession } from '../session'
import type { Action } from './ui'

export interface AnalysisActionsProps { session: StudioSession; coach: Action; ghosts: Action; hide?: Action }
export function AnalysisActions({ session, coach, ghosts, hide }: AnalysisActionsProps) {
  const { game } = session
  const { last, longest } = game.replay
  return <div className="analysis-actions">
    {last && <button onClick={() => { game.watch(last); hide?.() }}><RotateCcw />Last point</button>}
    {longest && longest !== last && <button onClick={() => { game.watch(longest); hide?.() }}><RotateCcw />Best rally</button>}
    {(game.shots.shots.length > 0 || session.analysis) && <button onClick={coach}><ChartScatter />AI Coach</button>}
    <button onClick={ghosts}><Ghost />Ghosts</button>
  </div>
}
