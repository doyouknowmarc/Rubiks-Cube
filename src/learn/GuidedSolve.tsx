import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import {
  SOLVED,
  applyMoves,
  formatMove,
  isSolved,
  parseMoves,
  toFaceletString,
  type CubeState,
  type Move,
} from '../cube'
import { CubeView } from '../render/CubeView'
import { CubeInput } from './CubeInput'

type Pace = 'slow' | 'steady' | 'quick'

const PACES: Record<Pace, { label: string; turnDuration: number; moveGap: number }> = {
  slow: { label: 'Slow', turnDuration: 900, moveGap: 520 },
  steady: { label: 'Steady', turnDuration: 620, moveGap: 300 },
  quick: { label: 'Quick', turnDuration: 360, moveGap: 140 },
}

const DEFAULT_SCRAMBLE = "R U2 F' L2 D B2 U' R2 F D2 L' U B R' D' F2 U L2"
const DEFAULT_STATE = applyMoves(SOLVED, parseMoves(DEFAULT_SCRAMBLE))
const GROUP_SIZE = 5

interface SolverReply { id: number; algorithm?: string; error?: string }

export function GuidedSolve() {
  const [startState, setStartState] = useState<CubeState>(DEFAULT_STATE)
  const [state, setState] = useState<CubeState>(DEFAULT_STATE)
  const [moves, setMoves] = useState<Move[]>([])
  const [cursor, setCursor] = useState(0)
  const [animating, setAnimating] = useState<Move | null>(null)
  const [playing, setPlaying] = useState(false)
  const [pace, setPace] = useState<Pace>('slow')
  const [preparing, setPreparing] = useState(true)
  const [solverError, setSolverError] = useState('')
  const [editing, setEditing] = useState(false)
  const workerRef = useRef<Worker | null>(null)
  const requestRef = useRef(0)

  const acceptReply = useCallback((reply: SolverReply) => {
    if (reply.id !== requestRef.current) return
    setPreparing(false)
    if (reply.error) {
      setSolverError('I could not build a guide for that layout. Check the stickers and try again.')
      return
    }
    try {
      setMoves(parseMoves(reply.algorithm ?? ''))
      setSolverError('')
    } catch {
      setSolverError('The move guide could not be read. Please try the cube again.')
    }
  }, [])

  useEffect(() => {
    const worker = new Worker(new URL('./guided-solver.worker.ts', import.meta.url), { type: 'module' })
    workerRef.current = worker
    worker.onmessage = (event: MessageEvent<SolverReply>) => acceptReply(event.data)
    worker.onerror = () => {
      setPreparing(false)
      setSolverError('The guide could not start. Reload the page and try again.')
    }
    const id = ++requestRef.current
    worker.postMessage({ id, facelets: toFaceletString(DEFAULT_STATE) })
    return () => {
      workerRef.current = null
      worker.terminate()
    }
  }, [acceptReply])

  const requestGuide = useCallback((nextState: CubeState) => {
    const worker = workerRef.current
    if (!worker) return
    const id = ++requestRef.current
    setPreparing(true)
    setSolverError('')
    setMoves([])
    worker.postMessage({ id, facelets: toFaceletString(nextState) })
  }, [])

  const useCustomState = (nextState: CubeState) => {
    setEditing(false)
    setPlaying(false)
    setAnimating(null)
    setCursor(0)
    setStartState(nextState)
    setState(nextState)
    requestGuide(nextState)
  }

  const reset = useCallback(() => {
    setPlaying(false)
    setAnimating(null)
    setCursor(0)
    setState(startState)
  }, [startState])

  const advance = useCallback(() => {
    if (!animating && !preparing && cursor < moves.length) setAnimating(moves[cursor])
  }, [animating, cursor, moves, preparing])

  useEffect(() => {
    if (!playing || animating || cursor >= moves.length) return
    const id = window.setTimeout(advance, PACES[pace].moveGap)
    return () => window.clearTimeout(id)
  }, [advance, animating, cursor, moves.length, pace, playing])

  const completeMove = useCallback(() => {
    const move = moves[cursor]
    if (!move) return
    setState((current) => applyMoves(current, [move]))
    setAnimating(null)
    setCursor((current) => {
      const next = current + 1
      if (next >= moves.length) setPlaying(false)
      return next
    })
  }, [cursor, moves])

  const togglePlay = () => {
    if (cursor >= moves.length) {
      reset()
      window.setTimeout(() => setPlaying(true), 20)
    } else setPlaying((current) => !current)
  }

  const groupStart = Math.min(Math.floor(cursor / GROUP_SIZE) * GROUP_SIZE, Math.max(0, moves.length - GROUP_SIZE))
  const visibleMoves = useMemo(() => moves.slice(groupStart, groupStart + GROUP_SIZE), [groupStart, moves])
  const groups = Math.max(1, Math.ceil(moves.length / GROUP_SIZE))
  const solved = !preparing && isSolved(state)

  if (editing) return <CubeInput state={startState} onCancel={() => setEditing(false)} onUse={useCustomState} />

  return (
    <div className="guided-solve">
      <div className="guided-solve-head">
        <div>
          <p className="eyebrow">Practice solve</p>
          <h3>{solved ? 'Solved — nice work.' : 'Follow your cube, one move at a time'}</h3>
        </div>
        <button className="button secondary compact" onClick={() => setEditing(true)}>Enter my cube</button>
      </div>
      <div className="guided-cube-canvas">
        <CubeView state={state} animatingMove={animating} onMoveComplete={completeMove} turnDuration={PACES[pace].turnDuration} interactive />
        <span className="drag-hint">Drag to rotate</span>
        {solved && <span className="solved-badge">Solved ✓</span>}
      </div>
      <div className="guided-controls">
        {preparing ? (
          <div className="guide-loading"><i /><span>Preparing your move guide…</span></div>
        ) : solverError ? (
          <p className="guide-error" role="alert">{solverError}</p>
        ) : solved ? (
          <p className="guide-complete">Every sticker now matches its centre. Reset to practise the same solve again.</p>
        ) : (
          <>
            <div className="move-group-head"><span>Move group {Math.min(groups, Math.floor(cursor / GROUP_SIZE) + 1)} of {groups}</span><small>{cursor} / {moves.length} moves</small></div>
            <div className="move-sequence guided-sequence" aria-label="Current move group">
              {visibleMoves.map((move, index) => {
                const absoluteIndex = groupStart + index
                return <span className={absoluteIndex === cursor ? 'current' : absoluteIndex < cursor ? 'done' : ''} key={`${formatMove(move)}-${absoluteIndex}`}>{formatMove(move)}</span>
              })}
            </div>
          </>
        )}
        <div className="control-row">
          <button className="button primary" onClick={advance} disabled={preparing || !!animating || cursor >= moves.length}>Next move</button>
          <button className="button secondary" onClick={togglePlay} disabled={preparing || moves.length === 0}>{playing ? 'Pause' : cursor >= moves.length ? 'Replay' : 'Play slowly'}</button>
          <button className="text-button" onClick={reset} disabled={cursor === 0}>Reset</button>
        </div>
        <div className="pace-row">
          <span>Animation pace</span>
          <div aria-label="Animation pace">
            {(Object.keys(PACES) as Pace[]).map((option) => <button key={option} aria-pressed={pace === option} onClick={() => setPace(option)}>{PACES[option].label}</button>)}
          </div>
        </div>
      </div>
    </div>
  )
}
