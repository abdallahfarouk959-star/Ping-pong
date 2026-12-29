import { Component, type ReactNode } from 'react'
import { Brand, Primary } from './ui'

export function Recovery({ lost }: { lost?: boolean }) {
  return <div className="scrim recovery"><section className="card glass">
    <Brand />
    <h2>{lost ? 'Graphics paused' : 'Studio unavailable'}</h2>
    <p>{lost ? 'Waiting for the graphics connection to recover. Your match is paused.' : 'This game needs WebGL 2. Check hardware acceleration in your browser and try again.'}</p>
    <Primary action={() => location.reload()}>Reload Studio</Primary>
  </section></div>
}
export class ErrorBoundary extends Component<{ children: ReactNode }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() { return this.state.failed ? <Recovery /> : this.props.children }
}
