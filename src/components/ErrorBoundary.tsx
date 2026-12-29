import { Component, type ReactNode } from 'react'
import { GAME_BRAND } from '../core/constants'

export function Recovery({ lost }: { lost?: boolean }) {
  return <div className="scrim recovery"><section className="card glass">
    <div className="brand"><span>{GAME_BRAND}</span></div>
    <h2>{lost ? 'Graphics paused' : 'Studio unavailable'}</h2>
    <p>{lost ? 'Waiting for the graphics connection to recover. Your match is paused.' : 'This game needs WebGL 2. Check hardware acceleration in your browser and try again.'}</p>
    <button className="primary" onClick={() => location.reload()}>Reload Studio</button>
  </section></div>
}
export class ErrorBoundary extends Component<{ children: ReactNode }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() { return this.state.failed ? <Recovery /> : this.props.children }
}
