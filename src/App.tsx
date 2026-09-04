import { lazy, Suspense, useEffect, useState } from 'react'

const StaticGuide = lazy(() => import('./learn/StaticGuide').then((module) => ({ default: module.StaticGuide })))
const PracticeGuide = lazy(() => import('./learn/BeginnerGuide').then((module) => ({ default: module.BeginnerGuide })))
const SpeedGuide = lazy(() => import('./learn/SpeedGuide').then((module) => ({ default: module.SpeedGuide })))
const AlgorithmLibrary = lazy(() => import('./learn/AlgorithmLibrary').then((module) => ({ default: module.AlgorithmLibrary })))
const PracticeTimer = lazy(() => import('./timer/PracticeTimer').then((module) => ({ default: module.PracticeTimer })))

type Route = 'learn' | 'practice' | 'speed' | 'algorithms' | 'timer'

const NAV: readonly { id: Route; label: string }[] = [
  { id: 'learn', label: 'Learn' },
  { id: 'practice', label: 'Practice' },
  { id: 'speed', label: 'Get faster' },
  { id: 'algorithms', label: 'Algorithms' },
  { id: 'timer', label: 'Timer' },
]

function routeFromHash(): Route {
  const route = window.location.hash.replace('#/', '').split('/')[0]
  return NAV.some((entry) => entry.id === route) ? (route as Route) : 'learn'
}

function CubeMark() {
  return <span className="cube-mark" aria-hidden="true">{Array.from({ length: 9 }, (_, i) => <i key={i} />)}</span>
}

export function App() {
  const [route, setRoute] = useState<Route>(routeFromHash)

  useEffect(() => {
    const onHashChange = () => setRoute(routeFromHash())
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [])

  return (
    <div className="app-shell">
      <header className="site-header">
        <a className="wordmark" href="#/learn" aria-label="Cubeflow home"><CubeMark /><span>cubeflow</span></a>
        <nav className="main-nav" aria-label="Main navigation">
          {NAV.map((item) => <a key={item.id} href={`#/${item.id}`} aria-current={route === item.id ? 'page' : undefined}>{item.label}</a>)}
        </nav>
        <a className="header-cta" href="#/timer">Start a solve</a>
      </header>

      <main>
        <Suspense fallback={<div className="page-loader"><span className="cube-mark" aria-hidden="true">{Array.from({ length: 9 }, (_, i) => <i key={i} />)}</span><p>Turning the cube…</p></div>}>
          {route === 'learn' && <StaticGuide />}
          {route === 'practice' && <PracticeGuide />}
          {route === 'speed' && <SpeedGuide />}
          {route === 'algorithms' && <AlgorithmLibrary />}
          {route === 'timer' && <PracticeTimer />}
        </Suspense>
      </main>

      <footer className="site-footer">
        <a className="wordmark small-wordmark" href="#/learn"><CubeMark /><span>cubeflow</span></a>
        <p>Learn the cube one calm step at a time.</p>
        <a href="#/learn/notation">Notation guide</a>
      </footer>
    </div>
  )
}
