/**
 * The solver page: enter a cube, get a solution, step through it.
 *
 * Deliberately built to work with no camera at all. Everything downstream —
 * scanning, live guidance — is an alternative *input* to this same page, which
 * means the hard parts (solving, animating, explaining) can be finished and
 * trusted before any camera code exists. It also means that when the scanner
 * does misfire, the user is never stranded: they can correct the net by hand and
 * carry on.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import {
  SOLVED,
  applyMove,
  applyMoves,
  formatMove,
  formatMoves,
  isSolved,
  quarterTurnCount,
  randomScramble,
  toFacelets,
  fromFacelets,
  stateFromString,
  validate,
  diff,
  FaceletError,
  type Colour,
  type CubeState,
  type Move,
} from '../cube'
import { solveBeginner, stepsByStage, type SolveStep } from '../cube/solvers/beginner'
import { KociembaClient } from '../cube/solvers/kociembaClient'
import { CubeView, pieceKey } from '../render/CubeView'
import { CubeNet } from './CubeNet'

type SolverMode = 'learn' | 'fast'

interface Solution {
  readonly mode: SolverMode
  readonly moves: Move[]
  readonly steps: SolveStep[]
  /** The state each move starts from, so scrubbing is instant. */
  readonly states: CubeState[]
}

/**
 * A scanned cube arrives as `#/solve?cube=<54 letters>`.
 *
 * Passing it through the URL rather than shared React state keeps the scanner
 * and the solver independent, survives a page reload, and means any cube state
 * is a link you can send to someone.
 */
function stateFromHash(): CubeState | null {
  const match = /[?&]cube=([URFDLB]{54})/.exec(window.location.hash)
  if (!match) return null
  try {
    return stateFromString(match[1])
  } catch {
    return null
  }
}

export function SolvePage() {
  const [state, setState] = useState<CubeState>(() => stateFromHash() ?? SOLVED)
  const [, setMode] = useState<SolverMode>('learn')
  const [solution, setSolution] = useState<Solution | null>(null)
  const [cursor, setCursor] = useState(0)
  const [animating, setAnimating] = useState<Move | null>(null)
  const [playing, setPlaying] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [editing, setEditing] = useState(false)
  const [focusPieces, setFocusPieces] = useState(true)

  const kociemba = useRef<KociembaClient | null>(null)

  // Start building the pruning tables immediately. They take about a second,
  // and doing it now means "Fastest solution" is instant when it is asked for.
  useEffect(() => {
    const client = new KociembaClient()
    kociemba.current = client
    void client.warmUp()
    return () => {
      client.dispose()
      kociemba.current = null
    }
  }, [])

  const facelets = useMemo(() => toFacelets(state), [state])
  const validation = useMemo(() => validate(state), [state])

  /** The state currently on screen: wherever the cursor has reached. */
  const displayState = solution ? solution.states[cursor] : state
  const currentMove = solution && cursor < solution.moves.length ? solution.moves[cursor] : null

  /** Which step the cursor sits inside, for the explanation panel. */
  const activeStep = useMemo(() => {
    if (!solution || solution.steps.length === 0) return null
    let seen = 0
    for (const step of solution.steps) {
      if (cursor < seen + step.moves.length) return step
      seen += step.moves.length
    }
    return solution.steps[solution.steps.length - 1]
  }, [solution, cursor])

  /** Pieces the current step touches, so the rest of the cube can fade back. */
  const highlight = useMemo(() => {
    if (!activeStep) return undefined
    return new Set(activeStep.piecesAffected.map((change) => pieceKey(change.ref)))
  }, [activeStep])

  const clearSolution = useCallback(() => {
    setSolution(null)
    setCursor(0)
    setPlaying(false)
    setAnimating(null)
  }, [])

  const scramble = useCallback(() => {
    clearSolution()
    setError(null)
    setState(applyMoves(SOLVED, randomScramble(25)))
  }, [clearSolution])

  const reset = useCallback(() => {
    clearSolution()
    setError(null)
    setState(SOLVED)
  }, [clearSolution])

  const solve = useCallback(
    async (which: SolverMode) => {
      setError(null)
      setBusy(true)
      setMode(which)
      try {
        const check = validate(state)
        if (!check.valid) {
          setError(check.issues.map((issue) => issue.hint).join(' '))
          return
        }

        let moves: Move[]
        let steps: SolveStep[] = []
        if (which === 'learn') {
          steps = solveBeginner(state)
          moves = steps.flatMap((step) => [...step.moves])
        } else {
          const client = kociemba.current
          if (!client) throw new Error('Solver is not available')
          moves = await client.solve(state)
        }

        // Precompute every intermediate state so scrubbing never stalls.
        const states: CubeState[] = [state]
        let running = state
        for (const move of moves) {
          running = applyMove(running, move)
          states.push(running)
        }

        setSolution({ mode: which, moves, steps, states })
        setCursor(0)
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : String(caught))
      } finally {
        setBusy(false)
      }
    },
    [state],
  )

  /** Advance one move, animating it. */
  const stepForward = useCallback(() => {
    if (!solution || cursor >= solution.moves.length || animating) return
    setAnimating(solution.moves[cursor])
  }, [solution, cursor, animating])

  const onMoveComplete = useCallback(() => {
    setAnimating(null)
    setCursor((c) => {
      const next = c + 1
      if (solution && next >= solution.moves.length) setPlaying(false)
      return next
    })
  }, [solution])

  const stepBack = useCallback(() => {
    if (animating) return
    setPlaying(false)
    setCursor((c) => Math.max(0, c - 1))
  }, [animating])

  // Autoplay: keep firing the next move while `playing` is set.
  useEffect(() => {
    if (!playing || animating || !solution) return
    if (cursor >= solution.moves.length) {
      setPlaying(false)
      return
    }
    const timer = setTimeout(() => setAnimating(solution.moves[cursor]), 90)
    return () => clearTimeout(timer)
  }, [playing, animating, solution, cursor])

  /** Apply a hand-edit from the net. */
  const editSticker = useCallback(
    (index: number, colour: Colour) => {
      clearSolution()
      setError(null)
      const next = [...facelets]
      next[index] = colour
      try {
        setState(fromFacelets(next))
      } catch (caught) {
        // The edit produced a piece that cannot exist. Keep the visible change
        // so the user can see what they did and carry on fixing it, but say why
        // it is not yet a legal cube.
        setError(
          caught instanceof FaceletError
            ? caught.message
            : 'That change does not describe a real cube piece.',
        )
      }
    },
    [facelets, clearSolution],
  )

  const suspectFacelets = useMemo(() => {
    if (validation.valid) return undefined
    // Highlight nothing specific unless the failure is pinned to stickers; the
    // orientation and parity laws implicate the cube as a whole.
    return new Set<number>()
  }, [validation])

  const solved = isSolved(displayState)

  return (
    <div className="stack">
      <div className="grid-2">
        <div className="stack">
          <div className="cube-stage">
            <CubeView
              state={displayState}
              highlight={solution && focusPieces ? highlight : undefined}
              animatingMove={animating}
              onMoveComplete={onMoveComplete}
            />
          </div>

          <div className="row">
            <button onClick={scramble} disabled={busy}>
              Scramble
            </button>
            <button onClick={reset} disabled={busy}>
              Reset
            </button>
            <button onClick={() => setEditing((e) => !e)} disabled={busy}>
              {editing ? 'Hide net' : 'Edit by hand'}
            </button>
            <span style={{ marginLeft: 'auto' }} className="pill">
              {solved ? 'solved' : 'scrambled'}
            </span>
          </div>

          {solution && (
            <label className="row small faint" style={{ gap: 7, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={focusPieces}
                onChange={(event) => setFocusPieces(event.target.checked)}
              />
              Fade the pieces this step does not touch
            </label>
          )}

          {editing && (
            <div className="card">
              <h2>Enter the cube by hand</h2>
              <p className="sub">
                Tap any sticker to cycle its colour. The centres are fixed — they are what define
                the colour scheme, so they cannot be wrong.
              </p>
              <CubeNet
                facelets={facelets}
                onChange={editSticker}
                suspect={suspectFacelets}
              />
            </div>
          )}

          {!validation.valid && (
            <div className="notice bad">
              <strong>This cube cannot be solved as entered.</strong>
              <ul>
                {validation.issues.map((issue) => (
                  <li key={issue.law}>{issue.hint}</li>
                ))}
              </ul>
            </div>
          )}

          {error && <div className="notice warn">{error}</div>}
        </div>

        <div className="stack">
          <div className="card">
            <h2>Solve it</h2>
            <p className="sub">
              Two solvers, and the difference between them is the whole point.
            </p>
            <div className="row">
              <button
                className="primary"
                onClick={() => void solve('learn')}
                disabled={busy || solved || !validation.valid}
              >
                Teach me
              </button>
              <button
                onClick={() => void solve('fast')}
                disabled={busy || solved || !validation.valid}
              >
                Fastest solution
              </button>
            </div>
            <p className="small muted" style={{ marginTop: 12, marginBottom: 0 }}>
              <strong>Teach me</strong> builds the cube up layer by layer in around 120 moves, and
              every step has a name and a reason.{' '}
              <strong>Fastest</strong> uses Kociemba&apos;s two-phase search for about 20 moves that
              are correct, impressive, and impossible to learn from.
            </p>
          </div>

          {solution && (
            <SolutionPanel
              solution={solution}
              cursor={cursor}
              activeStep={activeStep}
              playing={playing}
              animating={animating !== null}
              currentMove={currentMove}
              onPlayPause={() => setPlaying((p) => !p)}
              onForward={stepForward}
              onBack={stepBack}
              onSeek={(index) => {
                setPlaying(false)
                setAnimating(null)
                setCursor(index)
              }}
            />
          )}
        </div>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------

interface SolutionPanelProps {
  readonly solution: Solution
  readonly cursor: number
  readonly activeStep: SolveStep | null
  readonly playing: boolean
  readonly animating: boolean
  readonly currentMove: Move | null
  readonly onPlayPause: () => void
  readonly onForward: () => void
  readonly onBack: () => void
  readonly onSeek: (index: number) => void
}

function SolutionPanel({
  solution,
  cursor,
  activeStep,
  playing,
  animating,
  currentMove,
  onPlayPause,
  onForward,
  onBack,
  onSeek,
}: SolutionPanelProps) {
  const finished = cursor >= solution.moves.length

  return (
    <>
      <div className="card">
        <div className="spread" style={{ marginBottom: 12 }}>
          <h2 style={{ margin: 0 }}>
            {solution.mode === 'learn' ? 'Layer by layer' : 'Two-phase solution'}
          </h2>
          <span className="pill tabular">
            {solution.moves.length} moves · {quarterTurnCount(solution.moves)} quarter turns
          </span>
        </div>

        <div className="row" style={{ marginBottom: 12 }}>
          <button onClick={onBack} disabled={cursor === 0 || animating}>
            Back
          </button>
          <button className="primary" onClick={onPlayPause} disabled={finished}>
            {playing ? 'Pause' : 'Play'}
          </button>
          <button onClick={onForward} disabled={finished || animating}>
            Next
          </button>
          <span className="pill tabular" style={{ marginLeft: 'auto' }}>
            {Math.min(cursor + (finished ? 0 : 1), solution.moves.length)} / {solution.moves.length}
          </span>
        </div>

        {currentMove && (
          <div className="row" style={{ marginBottom: 12 }}>
            <span className="small faint">Next turn</span>
            <span className="move-badge current">{formatMove(currentMove)}</span>
            <span className="small muted">{describeMove(currentMove)}</span>
          </div>
        )}

        {finished && (
          <div className="notice" style={{ marginBottom: 12 }}>
            That is the whole solution — the cube is solved.
          </div>
        )}

        <div className="move-list" role="list">
          {solution.moves.map((move, index) => (
            <button
              key={index}
              role="listitem"
              className={`move-badge ${index === cursor ? 'current' : index < cursor ? 'done' : ''}`}
              onClick={() => onSeek(index)}
              title={`Jump to move ${index + 1}`}
            >
              {formatMove(move)}
            </button>
          ))}
        </div>
      </div>

      {activeStep && solution.mode === 'learn' && (
        <div className="card">
          <h2 style={{ fontSize: 15 }}>{activeStep.caseName}</h2>
          <p className="sub" style={{ marginBottom: 8 }}>
            {activeStep.algorithmName ?? 'Setup'} · {formatMoves(activeStep.moves)}
          </p>
          <p className="small">{activeStep.explanation}</p>
          <p className="small faint" style={{ marginBottom: 0, fontStyle: 'italic' }}>
            {diff(activeStep.stateBefore, activeStep.stateAfter).summary}.
          </p>
        </div>
      )}

      {solution.mode === 'learn' && (
        <StageList solution={solution} cursor={cursor} onSeek={onSeek} />
      )}
    </>
  )
}

function StageList({
  solution,
  cursor,
  onSeek,
}: {
  solution: Solution
  cursor: number
  onSeek: (index: number) => void
}) {
  const groups = useMemo(() => stepsByStage(solution.steps), [solution.steps])

  // Map every step to the move index it begins at, so clicking a step seeks.
  const stepOffsets = useMemo(() => {
    const offsets = new Map<SolveStep, number>()
    let running = 0
    for (const step of solution.steps) {
      offsets.set(step, running)
      running += step.moves.length
    }
    return offsets
  }, [solution.steps])

  const [open, setOpen] = useState<string | null>(groups[0]?.info.id ?? null)

  return (
    <div className="card">
      <h2>The seven stages</h2>
      <p className="sub">
        Each stage finishes what the one before it started, and never breaks it. That constraint is
        what makes the method learnable — and it is checked by the test suite on every build.
      </p>
      <div className="stage-list">
        {groups.map((group, groupIndex) => {
          const isOpen = open === group.info.id
          const moveCount = group.steps.reduce((total, step) => total + step.moves.length, 0)
          return (
            <div className="stage" key={group.info.id}>
              <button
                className="stage-head"
                onClick={() => setOpen(isOpen ? null : group.info.id)}
                aria-expanded={isOpen}
              >
                <span className="n">{groupIndex + 1}</span>
                <span className="title">{group.info.title}</span>
                <span className="count tabular">{moveCount} moves</span>
              </button>
              {isOpen && (
                <div className="stage-body">
                  <p className="stage-goal">{group.info.goal}</p>
                  {group.steps.map((step, stepIndex) => {
                    const offset = stepOffsets.get(step) ?? 0
                    const isActive = cursor >= offset && cursor < offset + step.moves.length
                    return (
                      <div
                        className={`step ${isActive ? 'active' : ''}`}
                        key={stepIndex}
                        onClick={() => onSeek(offset)}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter' || event.key === ' ') onSeek(offset)
                        }}
                      >
                        <span className="idx tabular">{stepIndex + 1}</span>
                        <span className="body">
                          <span className="case">{step.caseName}</span>
                          <span className="algorithm" style={{ display: 'block', margin: '4px 0' }}>
                            {formatMoves(step.moves)}
                          </span>
                          <span className="why">{step.explanation}</span>
                          <span className="effect" style={{ display: 'block' }}>
                            {diff(step.stateBefore, step.stateAfter).summary}.
                          </span>
                        </span>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}

const FACE_WORDS: Record<string, string> = {
  U: 'top',
  D: 'bottom',
  R: 'right',
  L: 'left',
  F: 'front',
  B: 'back',
}

/** Turn notation into an instruction you can follow without knowing notation. */
function describeMove(move: Move): string {
  const face = FACE_WORDS[move.face]
  if (move.amount === 2) return `Turn the ${face} face a half turn.`
  const direction = move.amount === 1 ? 'clockwise' : 'anticlockwise'
  return `Turn the ${face} face a quarter turn ${direction}, looking at that face.`
}
