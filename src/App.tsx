/**
 * App shell and routing.
 *
 * Hash routing rather than a router library: there are three routes, they never
 * nest, and hash URLs work when the app is opened from the iPhone home screen
 * without needing any server-side rewrite rules.
 */

import { useEffect, useState } from 'react'

import { SolvePage } from './ui/SolvePage'
import { ScanPage } from './ui/ScanPage'
import { LearnPage } from './learn/LearnPage'

type Route = 'solve' | 'scan' | 'learn'

const ROUTES: readonly { id: Route; hash: string; label: string }[] = [
  { id: 'scan', hash: '#/scan', label: 'Scan' },
  { id: 'solve', hash: '#/solve', label: 'Solve' },
  { id: 'learn', hash: '#/learn', label: 'Learn' },
]

function routeFromHash(): Route {
  const hash = window.location.hash
  if (hash.startsWith('#/learn')) return 'learn'
  if (hash.startsWith('#/scan')) return 'scan'
  return 'solve'
}

export function App() {
  const [route, setRoute] = useState<Route>(routeFromHash)

  useEffect(() => {
    const onHashChange = () => setRoute(routeFromHash())
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [])

  return (
    <div className="app">
      <header className="topbar">
        <a href="#/solve" className="brand">
          Cube <span>· scan, solve, understand</span>
        </a>
        <nav className="row" style={{ gap: 2 }}>
          {ROUTES.map((entry) => (
            <a
              key={entry.id}
              href={entry.hash}
              className="navlink"
              aria-current={route === entry.id ? 'page' : undefined}
            >
              {entry.label}
            </a>
          ))}
        </nav>
      </header>

      <main className="main">
        {route === 'solve' && <SolvePage />}
        {route === 'scan' && <ScanPage />}
        {route === 'learn' && <LearnPage />}
      </main>
    </div>
  )
}
