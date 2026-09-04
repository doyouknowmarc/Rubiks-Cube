import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { formatMoves, randomScramble } from '../cube'

interface SolveTime { id: number; ms: number; scramble: string }
const TIMES_KEY = 'cubeflow-times'
const formatTime = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, '0')}.${String(Math.floor((ms % 1000) / 10)).padStart(2, '0')}`

export function PracticeTimer() {
  const [scramble, setScramble] = useState(() => formatMoves(randomScramble(20)))
  const [times, setTimes] = useState<SolveTime[]>(() => { try { return JSON.parse(localStorage.getItem(TIMES_KEY) ?? '[]') as SolveTime[] } catch { return [] } })
  const [running, setRunning] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  const [ready, setReady] = useState(false)
  const startRef = useRef(0)

  useEffect(() => {
    if (!running) return
    let frame = 0
    const tick = () => { setElapsed(performance.now() - startRef.current); frame = requestAnimationFrame(tick) }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [running])

  const saveTimes = (next: SolveTime[]) => { setTimes(next); localStorage.setItem(TIMES_KEY, JSON.stringify(next)) }
  const start = useCallback(() => { setElapsed(0); startRef.current = performance.now(); setRunning(true) }, [])
  const stop = useCallback(() => {
    const final = performance.now() - startRef.current
    setElapsed(final); setRunning(false); setReady(false)
    saveTimes([{ id: Date.now(), ms: final, scramble }, ...times].slice(0, 50))
    setScramble(formatMoves(randomScramble(20)))
  }, [scramble, times])

  useEffect(() => {
    const down = (event: KeyboardEvent) => { if (event.code !== 'Space' || event.repeat || ['INPUT', 'TEXTAREA'].includes((event.target as HTMLElement).tagName)) return; event.preventDefault(); if (running) stop(); else setReady(true) }
    const up = (event: KeyboardEvent) => { if (event.code !== 'Space' || ['INPUT', 'TEXTAREA'].includes((event.target as HTMLElement).tagName)) return; event.preventDefault(); if (!running && ready) start() }
    window.addEventListener('keydown', down); window.addEventListener('keyup', up)
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up) }
  }, [ready, running, start, stop])

  const average = useMemo(() => times.length ? times.reduce((sum, time) => sum + time.ms, 0) / times.length : null, [times])
  const best = useMemo(() => times.length ? Math.min(...times.map((time) => time.ms)) : null, [times])

  return (
    <div className="timer-page">
      <section className="timer-top"><p className="eyebrow mint-text">Practice mode</p><h1>Quiet hands. Clear head.</h1><div className="scramble-line"><span>Scramble</span><code>{scramble}</code><button onClick={() => setScramble(formatMoves(randomScramble(20)))} aria-label="New scramble">↻</button></div></section>
      <button className={`timer-face ${running ? 'running' : ''} ${ready ? 'ready' : ''}`} onPointerDown={() => !running && setReady(true)} onPointerUp={() => running ? stop() : ready && start()}>
        <span>{ready && !running ? 'Release to start' : running ? 'Tap or press space to stop' : times.length ? 'Tap or hold space to start' : 'Ready when you are'}</span><b>{formatTime(elapsed)}</b><i>{running ? 'stay smooth' : 'spacebar or tap'}</i>
      </button>
      <section className="timer-dashboard">
        <div className="stats-row"><div><span>Solves</span><b>{times.length || '—'}</b></div><div><span>Average</span><b>{average === null ? '—' : formatTime(average)}</b></div><div><span>Personal best</span><b>{best === null ? '—' : formatTime(best)}</b></div></div>
        <div className="history-card"><div className="history-head"><div><p className="eyebrow">Solve history</p><h2>Your recent times</h2></div>{times.length > 0 && <button className="text-button danger" onClick={() => saveTimes([])}>Clear all</button>}</div>
          {times.length ? <ol>{times.slice(0, 10).map((time, index) => <li key={time.id}><span>#{times.length - index}</span><b>{formatTime(time.ms)}</b><code>{time.scramble}</code></li>)}</ol> : <div className="empty-state timer-empty"><span>◷</span><b>No solves yet</b><p>Your first finished time will appear here.</p></div>}
        </div>
      </section>
    </div>
  )
}
