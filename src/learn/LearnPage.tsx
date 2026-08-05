/**
 * The teaching site.
 *
 * Every claim about an algorithm on this page is computed by the engine as the
 * page renders — the piece counts, the orders, the descriptions of what moves.
 * None of it is typed out by hand. The same claims are asserted at build time in
 * `tests/learn.test.ts`, so a wrong statement fails the build rather than
 * misleading a reader.
 */

import { useCallback, useEffect, useMemo, useState } from 'react'

import {
  SOLVED,
  applyMoves,
  effectOf,
  formatMove,
  isPureThreeCycle,
  order,
  parseMoves,
  quarterTurnCount,
  sequenceToState,
  type CubeState,
  type Move,
} from '../cube'
import { CubeView, pieceKey } from '../render/CubeView'
import { CHAPTERS, type AlgorithmCase, type Chapter, type Demo } from './chapters'

export function LearnPage() {
  const [openChapter, setOpenChapter] = useState<string>(() => {
    const match = /#\/learn\/([a-z-]+)/.exec(window.location.hash)
    return match?.[1] ?? CHAPTERS[0].id
  })

  useEffect(() => {
    const onHashChange = () => {
      const match = /#\/learn\/([a-z-]+)/.exec(window.location.hash)
      if (match) setOpenChapter(match[1])
    }
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [])

  const chapter = CHAPTERS.find((c) => c.id === openChapter) ?? CHAPTERS[0]

  // Start each chapter at the top. Chapters differ enormously in length — the
  // walkthroughs run several screens — so keeping the scroll position drops the
  // reader into the middle of the new chapter, or past its end entirely.
  useEffect(() => {
    window.scrollTo({ top: 0 })
  }, [openChapter])

  return (
    <div className="stack">
      <div className="card">
        <h2>How a Rubik&apos;s Cube actually works</h2>
        <p className="sub" style={{ marginBottom: 0 }}>
          Not a list of algorithms to memorise. What is really happening to the pieces when you
          turn a face, why the standard algorithms move three pieces and leave the rest alone, and
          why some positions are impossible no matter how long you try.
        </p>
      </div>

      <nav className="card" aria-label="Chapters">
        <div className="stage-list">
          {CHAPTERS.map((entry) => (
            <button
              key={entry.id}
              className="stage-head"
              style={{
                border: '1px solid var(--border)',
                borderRadius: 'var(--radius-sm)',
                background: entry.id === chapter.id ? '#1a1f2b' : 'var(--bg-sunken)',
                alignItems: 'flex-start',
              }}
              onClick={() => {
                setOpenChapter(entry.id)
                window.location.hash = `#/learn/${entry.id}`
              }}
              aria-current={entry.id === chapter.id ? 'true' : undefined}
            >
              <span className="n" style={{ paddingTop: 2 }}>
                {entry.number}
              </span>
              <span style={{ flex: 1 }}>
                <span className="title" style={{ display: 'block' }}>
                  {entry.title}
                </span>
                <span className="tiny faint" style={{ display: 'block', marginTop: 2 }}>
                  {entry.summary}
                </span>
              </span>
            </button>
          ))}
        </div>
      </nav>

      <ChapterView chapter={chapter} />

      <div className="row">
        {chapter.number > 1 && (
          <button
            onClick={() => {
              const previous = CHAPTERS[chapter.number - 2]
              setOpenChapter(previous.id)
              window.location.hash = `#/learn/${previous.id}`
            }}
          >
            ← {CHAPTERS[chapter.number - 2].title}
          </button>
        )}
        {chapter.number < CHAPTERS.length && (
          <button
            className="primary"
            style={{ marginLeft: 'auto' }}
            onClick={() => {
              const next = CHAPTERS[chapter.number]
              setOpenChapter(next.id)
              window.location.hash = `#/learn/${next.id}`
            }}
          >
            {CHAPTERS[chapter.number].title} →
          </button>
        )}
      </div>
    </div>
  )
}

function ChapterView({ chapter }: { chapter: Chapter }) {
  return (
    <article className="card">
      <p className="tiny faint" style={{ marginBottom: 2 }}>
        Chapter {chapter.number}
      </p>
      <h2 style={{ fontSize: 21, marginBottom: 10 }}>{chapter.title}</h2>

      {chapter.holdNote && (
        <aside className="hold-note">
          <span className="hold-note-label">Before you start</span>
          <Markup text={chapter.holdNote} />
        </aside>
      )}

      {chapter.sections.map((section, index) => (
        <section key={index} style={{ marginTop: index === 0 ? 0 : 26 }}>
          {section.heading && (
            <h3 style={{ fontSize: 15, marginBottom: 8, color: 'var(--text)' }}>
              {section.heading}
            </h3>
          )}
          {section.body.map((paragraph, i) => (
            <p key={i} style={{ fontSize: 15 }}>
              <Markup text={paragraph} />
            </p>
          ))}
          {section.aside && (
            <aside
              className="notice"
              style={{
                borderLeft: '3px solid var(--accent)',
                margin: '14px 0',
                fontSize: 14,
              }}
            >
              <Markup text={section.aside} />
            </aside>
          )}
          {section.cases?.map((entry, i) => (
            <CaseBlock key={entry.algorithm + i} entry={entry} index={i + 1} />
          ))}
          {section.demos?.map((demo) => (
            <DemoBlock key={demo.algorithm} demo={demo} />
          ))}
        </section>
      ))}
    </article>
  )
}

/**
 * One row of a "what you see → what to do" table.
 *
 * The algorithm is playable in place, and the engine's own description of what it
 * did appears underneath — so the reader can check the instruction against the
 * cube rather than taking it on trust. Which is the same reason the build asserts
 * it: see `tests/walkthrough.test.ts`.
 */
function CaseBlock({ entry, index }: { entry: AlgorithmCase; index: number }) {
  const [open, setOpen] = useState(false)

  return (
    <div className="case">
      <div className="case-head">
        <span className="case-n">{index}</span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <p className="case-when">
            <Markup text={entry.when} />
          </p>
          {entry.hold && (
            <p className="case-hold">
              <Markup text={entry.hold} />
            </p>
          )}
          <div className="case-alg-row">
            <code className="case-alg">{entry.algorithm}</code>
            <button className="ghost tiny-btn" onClick={() => setOpen((o) => !o)}>
              {open ? 'Hide' : 'Show me'}
            </button>
          </div>
          <p className="case-then">
            <Markup text={entry.then} />
          </p>
        </div>
      </div>
      {open && <DemoBlock demo={{ algorithm: entry.algorithm }} />}
    </div>
  )
}

/**
 * Minimal inline formatting: `code`, **bold** and *italic*.
 *
 * A markdown library would be several hundred kilobytes to support three
 * constructs that appear in files we control. This is not general-purpose
 * markdown and is not fed untrusted input.
 *
 * Alternation order matters: `**bold**` has to be tried before `*italic*`, or
 * the italic branch would match the first two asterisks of a bold marker and
 * leave stray ones on the page.
 */
function Markup({ text }: { text: string }) {
  const parts = useMemo(() => {
    const tokens: { kind: 'text' | 'code' | 'bold' | 'italic'; value: string }[] = []
    const pattern = /`([^`]+)`|\*\*([^*]+)\*\*|\*([^*]+)\*/g
    let last = 0
    let match: RegExpExecArray | null

    while ((match = pattern.exec(text)) !== null) {
      if (match.index > last) {
        tokens.push({ kind: 'text', value: text.slice(last, match.index) })
      }
      if (match[1] !== undefined) tokens.push({ kind: 'code', value: match[1] })
      else if (match[2] !== undefined) tokens.push({ kind: 'bold', value: match[2] })
      else tokens.push({ kind: 'italic', value: match[3] })
      last = match.index + match[0].length
    }
    if (last < text.length) tokens.push({ kind: 'text', value: text.slice(last) })
    return tokens
  }, [text])

  return (
    <>
      {parts.map((part, index) =>
        part.kind === 'code' ? (
          <code
            key={index}
            style={{
              background: 'var(--bg-sunken)',
              border: '1px solid var(--border)',
              borderRadius: 4,
              padding: '1px 5px',
              fontSize: '0.88em',
            }}
          >
            {part.value}
          </code>
        ) : part.kind === 'bold' ? (
          <strong key={index}>{part.value}</strong>
        ) : part.kind === 'italic' ? (
          <em key={index}>{part.value}</em>
        ) : (
          <span key={index}>{part.value}</span>
        ),
      )}
    </>
  )
}

/**
 * An interactive demonstration.
 *
 * Two features do the teaching work. Pieces the algorithm does not touch are
 * dimmed, so "this moves exactly three pieces" becomes something you can see
 * rather than something you have to take on trust. And the description
 * underneath is generated by the engine's diff, so it cannot disagree with what
 * the cube on screen just did.
 */
function DemoBlock({ demo }: { demo: Demo }) {
  const moves = useMemo(() => parseMoves(demo.algorithm), [demo.algorithm])

  const [state, setState] = useState<CubeState>(SOLVED)
  const [cursor, setCursor] = useState(0)
  const [animating, setAnimating] = useState<Move | null>(null)
  const [playing, setPlaying] = useState(false)
  const [repeats, setRepeats] = useState(0)
  const [dimUntouched, setDimUntouched] = useState(true)

  const analysis = useMemo(() => {
    const effect = effectOf(moves)
    return {
      effect,
      order: order(sequenceToState(moves)),
      pure: isPureThreeCycle(moves),
      highlight: new Set(effect.changed.map((change) => pieceKey(change.ref))),
    }
  }, [moves])

  const reset = useCallback(() => {
    setPlaying(false)
    setAnimating(null)
    setState(SOLVED)
    setCursor(0)
    setRepeats(0)
  }, [])

  const stepForward = useCallback(() => {
    if (animating) return
    setAnimating(moves[cursor % moves.length])
  }, [animating, moves, cursor])

  const onMoveComplete = useCallback(() => {
    const move = moves[cursor % moves.length]
    setState((current) => applyMoves(current, [move]))
    setAnimating(null)
    setCursor((c) => {
      const next = c + 1
      if (next % moves.length === 0) {
        setRepeats((r) => r + 1)
        setPlaying(false)
      }
      return next
    })
  }, [moves, cursor])

  useEffect(() => {
    if (!playing || animating) return
    const timer = setTimeout(() => setAnimating(moves[cursor % moves.length]), 60)
    return () => clearTimeout(timer)
  }, [playing, animating, moves, cursor])

  const positionInRun = cursor % moves.length

  return (
    <div className="demo">
      <div className="demo-grid">
        <div
          className="demo-stage"
          style={{ background: 'transparent', border: 'none', borderRadius: 'var(--radius)' }}
        >
          <CubeView
            state={state}
            highlight={dimUntouched ? analysis.highlight : undefined}
            animatingMove={animating}
            onMoveComplete={onMoveComplete}
            turnDuration={260}
          />
        </div>

        <div>
          <div className="algorithm" style={{ marginBottom: 10 }}>
            {moves.map((move, index) => (
              <span
                key={index}
                style={{
                  color:
                    index === positionInRun && (playing || animating)
                      ? 'var(--accent)'
                      : index < positionInRun
                        ? 'var(--text)'
                        : 'var(--text-faint)',
                  fontWeight: index === positionInRun ? 700 : 500,
                  marginRight: 7,
                }}
              >
                {formatMove(move)}
              </span>
            ))}
          </div>

          {demo.caption && (
            <p className="small" style={{ marginBottom: 10 }}>
              <Markup text={demo.caption} />
            </p>
          )}

          <div className="row" style={{ marginBottom: 10, gap: 7 }}>
            <button onClick={() => setPlaying((p) => !p)}>{playing ? 'Pause' : 'Play'}</button>
            <button onClick={stepForward} disabled={!!animating}>
              Step
            </button>
            <button onClick={reset} disabled={cursor === 0}>
              Reset
            </button>
          </div>

          <div className="row" style={{ gap: 7, marginBottom: 10 }}>
            <span className="pill tabular">
              {analysis.effect.pieceCount} pieces disturbed
            </span>
            <span className="pill tabular">order {analysis.order}</span>
            <span className="pill tabular">{quarterTurnCount(moves)} quarter turns</span>
            {analysis.pure && <span className="pill good">pure 3-cycle</span>}
          </div>

          {/* The engine's own description, not a hand-written one. */}
          <p className="small muted" style={{ marginBottom: 10 }}>
            {analysis.effect.summary}.
          </p>

          {repeats > 0 && (
            <p className="small" style={{ marginBottom: 10 }}>
              Repeated {repeats} {repeats === 1 ? 'time' : 'times'}.{' '}
              {repeats >= analysis.order ? (
                <strong>Back to solved — that is the order of this sequence.</strong>
              ) : (
                <span className="faint">
                  {analysis.order - repeats} more to come back to solved.
                </span>
              )}
            </p>
          )}

          <label className="row tiny faint" style={{ gap: 6, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={dimUntouched}
              onChange={(event) => setDimUntouched(event.target.checked)}
            />
            Fade the pieces this algorithm never touches
          </label>
        </div>
      </div>
    </div>
  )
}
