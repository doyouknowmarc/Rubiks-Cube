import { useCallback, useEffect, useMemo, useState } from 'react'

import { SOLVED, applyMoves, formatMove, invertMoves, parseMoves, type CubeState, type Move } from '../cube'
import { CubeView, type CubeViewPreset } from '../render/CubeView'
import { pieceKeysForMove } from '../render/cubeGeometry'

type Pace = 'slow' | 'steady' | 'quick'

const PACES: Record<Pace, { label: string; turnDuration: number; moveGap: number }> = {
  slow: { label: 'Slow', turnDuration: 900, moveGap: 520 },
  steady: { label: 'Steady', turnDuration: 620, moveGap: 300 },
  quick: { label: 'Quick', turnDuration: 360, moveGap: 140 },
}

interface CubeLessonProps {
  algorithm: string
  label?: string
  targetAlgorithm?: string
  view?: CubeViewPreset
  focus?: string
  focusTone?: 'white' | 'yellow' | 'middle'
  before?: string
  after?: string
}

export function CubeLesson({
  algorithm,
  label = 'Watch the moves',
  targetAlgorithm = '',
  view = 'top',
  focus = 'Current pieces',
  focusTone = 'yellow',
  before = 'Ready to begin',
  after = 'Target reached',
}: CubeLessonProps) {
  const moves = useMemo(() => parseMoves(algorithm), [algorithm])
  const targetState = useMemo(() => applyMoves(SOLVED, parseMoves(targetAlgorithm)), [targetAlgorithm])
  const initialState = useMemo(() => applyMoves(targetState, invertMoves(moves)), [moves, targetState])
  const [state, setState] = useState<CubeState>(initialState)
  const [cursor, setCursor] = useState(0)
  const [animating, setAnimating] = useState<Move | null>(null)
  const [playing, setPlaying] = useState(false)
  const [pace, setPace] = useState<Pace>('slow')
  const [showMoveHighlight, setShowMoveHighlight] = useState(false)
  const activeMove = animating ?? moves[cursor] ?? moves[moves.length - 1]
  const highlightedPieces = useMemo(
    () => showMoveHighlight && activeMove ? pieceKeysForMove(activeMove) : undefined,
    [activeMove, showMoveHighlight],
  )

  const reset = useCallback(() => {
    setPlaying(false)
    setAnimating(null)
    setState(initialState)
    setCursor(0)
  }, [initialState])

  useEffect(reset, [reset])

  const advance = useCallback(() => {
    if (!animating && cursor < moves.length) setAnimating(moves[cursor])
  }, [animating, cursor, moves])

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

  return (
    <div className="cube-lesson">
      <div className="cube-canvas">
        <CubeView state={state} highlight={highlightedPieces} view={view} animatingMove={animating} onMoveComplete={completeMove} turnDuration={PACES[pace].turnDuration} interactive />
        <span className="drag-hint">Drag to rotate</span>
      </div>
      <div className="cube-controls">
        <p className="eyebrow">{label}</p>
        <div className="lesson-focus">
          <span className={`focus-swatch ${focusTone}`} />
          <span><small>{focus}</small><b>{cursor === 0 ? before : cursor >= moves.length ? after : `${cursor} of ${moves.length} moves complete`}</b></span>
        </div>
        <button className="move-highlight-toggle" aria-pressed={showMoveHighlight} onClick={() => setShowMoveHighlight((current) => !current)}>
          <span className="toggle-track"><i /></span>
          <span><b>Highlight this move</b><small>Dim everything except the face about to turn</small></span>
        </button>
        <div className="move-sequence" aria-label={`Algorithm: ${algorithm}`}>
          {moves.map((move, index) => <span className={index === cursor ? 'current' : index < cursor ? 'done' : ''} key={`${formatMove(move)}-${index}`}>{formatMove(move)}</span>)}
        </div>
        <div className="control-row">
          <button className="button primary" onClick={togglePlay}>{playing ? 'Pause' : cursor >= moves.length ? 'Replay' : 'Play'}</button>
          <button className="button secondary" onClick={advance} disabled={!!animating || cursor >= moves.length}>Next move</button>
          <button className="text-button" onClick={reset} disabled={cursor === 0}>Reset</button>
        </div>
        <div className="pace-row">
          <span>Animation pace</span>
          <div aria-label="Animation pace">
            {(Object.keys(PACES) as Pace[]).map((option) => (
              <button
                key={option}
                aria-pressed={pace === option}
                onClick={() => setPace(option)}
              >
                {PACES[option].label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

export function AlgorithmText({ children }: { children: string }) {
  return <code className="algorithm-text" aria-label={`Algorithm ${children}`}>{children}</code>
}
