import { useEffect, useMemo, useRef, useState } from 'react'

import { AlgorithmText, CubeLesson } from './CubeLesson'
import { GuidedSolve } from './GuidedSolve'

interface Lesson {
  id: string; number: string; title: string; short: string; time: string
  goal: string; algorithm: string; hold: string; checkpoints: readonly string[]; tip: string
  targetAlgorithm: string; view: 'top' | 'side' | 'bottom'
  focus: string; focusTone: 'white' | 'yellow' | 'middle'; before: string; after: string
}

export const LESSONS: readonly Lesson[] = [
  {
    id: 'cross', number: '01', title: 'Build the white cross', short: 'Cross', time: '5–10 min',
    goal: 'Make a white plus, then match every side sticker with its centre. You are solving a layer—not just a white face.',
    algorithm: 'F2',
    targetAlgorithm: "R U R' U L' U' L U2", view: 'bottom',
    focus: 'White cross', focusTone: 'white', before: 'Three edges placed; one is waiting above', after: 'Four white edges match their side centres',
    hold: 'Keep white on the bottom. Find a white edge in the top layer, line its side colour up with the matching centre, then turn that face twice.',
    checkpoints: ['Four white edge stickers face down', 'All four side colours match their centres', 'Ignore the corners for now'],
    tip: 'Centres never move. They are your map: every piece belongs between the centres that match its colours.',
  },
  {
    id: 'corners', number: '02', title: 'Finish the white layer', short: 'Corners', time: '10–15 min',
    goal: 'Put each white corner between its three matching centres without breaking your cross.',
    algorithm: "R U R'",
    targetAlgorithm: "U R U' R' U' F' U F U2 U' L' U L U F U' F'", view: 'bottom',
    focus: 'White corner', focusTone: 'white', before: 'Front-right corner is above its home', after: 'The white bottom layer is complete',
    hold: 'Place the target corner above its home at the front-right. If white faces right, use the three-move insertion shown here.',
    checkpoints: ['The entire bottom face is white', 'The bottom row of every side is one colour', 'A wrong corner can be lifted out and tried again'],
    tip: 'Always move a corner above its destination before inserting it. That one habit removes most beginner confusion.',
  },
  {
    id: 'middle', number: '03', title: 'Solve the middle layer', short: 'Middle', time: '15–20 min',
    goal: 'Insert the four edges without yellow. The finished white layer stays safely on the bottom.',
    algorithm: "U R U' R' U' F' U F",
    targetAlgorithm: "R U R' U R U2 R'", view: 'side',
    focus: 'Middle edge', focusTone: 'middle', before: 'The green-orange edge is lined up on top', after: 'The first two layers are complete',
    hold: 'Match the front colour of a top edge with its centre. If its other colour belongs on the right, use this right-hand insertion.',
    checkpoints: ['Find top edges with no yellow sticker', 'Make an upside-down T with the front centre', 'Use the mirrored sequence when the edge belongs left'],
    tip: 'No useful edge on top? Use an insertion once to eject a wrong middle edge, then insert it correctly.',
  },
  {
    id: 'yellow-cross', number: '04', title: 'Make the yellow cross', short: 'Yellow cross', time: '5–10 min',
    goal: 'Turn the yellow edges upward. Side colours do not need to match yet.',
    algorithm: "F R U R' U' F'",
    targetAlgorithm: "R U2 R' U' R U' R'", view: 'top',
    focus: 'Yellow edges', focusTone: 'yellow', before: 'Orient the line into a cross', after: 'The yellow cross is complete',
    hold: 'Hold a line horizontally. Hold an L like a small corner in the back-left. From a dot, run the sequence and reassess.',
    checkpoints: ['Only inspect the four yellow edges', 'Dot becomes L, L becomes line, line becomes cross', 'Do not rotate the whole cube mid-algorithm'],
    tip: 'Recognition matters as much as the moves. Pause, name the shape, orient it, then execute.',
  },
  {
    id: 'yellow-face', number: '05', title: 'Complete the yellow face', short: 'Yellow face', time: '10 min',
    goal: 'Orient the last four corners so every yellow sticker faces upward.',
    algorithm: "R U R' U R U2 R'",
    targetAlgorithm: "R U R' U' R' F R2 U' R' U' R U R' F'", view: 'top',
    focus: 'Yellow face', focusTone: 'yellow', before: 'The cross is safe; the corners need turning', after: 'Every yellow sticker faces upward',
    hold: 'This sequence is called Sune. Put the single solved yellow corner at the front-left, perform Sune, then reassess the top.',
    checkpoints: ['Keep the yellow cross intact', 'Count upward-facing yellow corners', 'Repeat only after reorienting the top case'],
    tip: 'The cube may look less solved halfway through. Finish every algorithm before judging the result.',
  },
  {
    id: 'last-corners', number: '06', title: 'Position the last corners', short: 'Place corners', time: '5–10 min',
    goal: 'Move the yellow corners into their correct locations. Their yellow stickers already face up.',
    algorithm: "R' F R' B2 R F' R' B2 R2",
    targetAlgorithm: "R2 U' R' U' R U R U R U' R", view: 'top',
    focus: 'Yellow corners', focusTone: 'yellow', before: 'Yellow faces up, but the corner side colours do not match', after: 'All four corners sit between the right centres',
    hold: 'Find one corner whose three colours already match its surrounding centres. Keep that solved corner at the front-left while the other three cycle.',
    checkpoints: ['A corner is correct when all three colours belong there', 'One correct corner is enough to start', 'Turn only U afterward to realign the layer'],
    tip: 'Position and orientation are different. At this stage, judge the side colours—not the yellow sticker.',
  },
  {
    id: 'last-edges', number: '07', title: 'Finish the cube', short: 'Finish', time: '5 min',
    goal: 'Cycle the final three edges into place and make the last alignment turn.',
    algorithm: "R2 U' R' U' R U R U R U' R",
    targetAlgorithm: '', view: 'top',
    focus: 'Final yellow edges', focusTone: 'yellow', before: 'Corners are solved; three edges still need cycling', after: 'Every face is solved',
    hold: 'If one side is already solved, hold it at the back. This Ua permutation cycles the other three top edges.',
    checkpoints: ['Corners remain solved', 'Look for one complete side', 'Finish with U, U′ or U2 if needed'],
    tip: 'Your first solve matters more than your first time. Repeat the method until the decisions feel familiar.',
  },
]

const STORAGE_KEY = 'cubeflow-progress'

export function BeginnerGuide() {
  const hashStep = window.location.hash.split('/')[2]
  const initialIndex = Math.max(0, LESSONS.findIndex((lesson) => lesson.id === hashStep))
  const [activeIndex, setActiveIndex] = useState(initialIndex)
  const [completed, setCompleted] = useState<Set<string>>(() => {
    try { return new Set(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]') as string[]) } catch { return new Set() }
  })
  const footerRef = useRef<HTMLDivElement | null>(null)
  const lesson = LESSONS[activeIndex]
  const percent = Math.round((completed.size / LESSONS.length) * 100)
  const allDone = completed.size === LESSONS.length

  useEffect(() => {
    const onHash = () => {
      const index = LESSONS.findIndex((entry) => entry.id === window.location.hash.split('/')[2])
      if (index >= 0) setActiveIndex(index)
    }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  const selectLesson = (index: number, reveal = false) => {
    setActiveIndex(index)
    window.location.hash = `#/practice/${LESSONS[index].id}`
    if (reveal) window.requestAnimationFrame(() => document.getElementById('journey')?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
  }

  const selectFromFooter = (index: number) => {
    const before = footerRef.current?.getBoundingClientRect().top
    const root = document.documentElement
    const previousAnchor = root.style.getPropertyValue('overflow-anchor')
    root.style.setProperty('overflow-anchor', 'none')
    selectLesson(index)
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        if (before !== undefined) {
          const after = footerRef.current?.getBoundingClientRect().top
          if (after !== undefined) {
            const previousBehavior = root.style.scrollBehavior
            root.style.scrollBehavior = 'auto'
            window.scrollBy(0, after - before)
            root.style.scrollBehavior = previousBehavior
          }
        }
        if (previousAnchor) root.style.setProperty('overflow-anchor', previousAnchor)
        else root.style.removeProperty('overflow-anchor')
      })
    })
  }

  const toggleComplete = () => setCompleted((current) => {
    const next = new Set(current)
    if (next.has(lesson.id)) next.delete(lesson.id); else next.add(lesson.id)
    localStorage.setItem(STORAGE_KEY, JSON.stringify([...next]))
    return next
  })

  const completedLabel = useMemo(() => `${completed.size} of ${LESSONS.length} lessons complete`, [completed.size])

  return (
    <>
      <section className="hero guide-hero">
        <div className="hero-copy">
          <p className="eyebrow coral">Guided practice</p>
          <h1>Try every move.<br /><em>Keep your place.</em></h1>
          <p className="hero-lede">Use a prepared scramble or enter your own stickers. The cube moves with you while you practise each algorithm at your own pace.</p>
          <div className="hero-actions">
            <button className="button primary large" onClick={() => selectLesson(Math.min(completed.size, LESSONS.length - 1), true)}>{completed.size ? 'Continue practice' : 'Choose a lesson'}</button>
            <a className="button secondary large" href="#/learn">Open the static guide</a>
          </div>
          <div className="trust-row"><span><b>7</b> clear steps</span><span><b>8</b> core algorithms</span><span><b>∞</b> satisfying solves</span></div>
        </div>
        <div className="hero-guide-wrap"><GuidedSolve /></div>
      </section>

      <section className="journey-section" id="journey">
        <div className="section-heading">
          <div><p className="eyebrow">The beginner journey</p><h2>One layer at a time</h2></div>
          <div className="progress-summary" aria-label={completedLabel}><span>{completedLabel}</span><div className="progress-track"><i style={{ width: `${percent}%` }} /></div></div>
        </div>

        <div className="lesson-layout">
          <aside className="lesson-nav" aria-label="Beginner lessons">
            {LESSONS.map((entry, index) => (
              <button key={entry.id} className={index === activeIndex ? 'active' : ''} onClick={() => selectLesson(index)}>
                <span className={`lesson-status ${completed.has(entry.id) ? 'complete' : ''}`}>{completed.has(entry.id) ? '✓' : entry.number}</span>
                <span><b>{entry.short}</b><small>{entry.time}</small></span>
              </button>
            ))}
          </aside>

          <article className="lesson-card">
            <div className="lesson-card-copy">
              <div className="lesson-meta"><span>Step {lesson.number}</span><span>{lesson.time}</span></div>
              <h2>{lesson.title}</h2><p className="lesson-goal">{lesson.goal}</p>
              <div className="hold-card"><span className="hold-icon">↗</span><div><b>Set up the cube</b><p>{lesson.hold}</p></div></div>
              <div className="algorithm-callout"><span>Core move</span><AlgorithmText>{lesson.algorithm}</AlgorithmText></div>
              <ul className="check-list">{lesson.checkpoints.map((checkpoint) => <li key={checkpoint}>{checkpoint}</li>)}</ul>
              <div className="coach-tip"><b>Coach’s tip</b><p>{lesson.tip}</p></div>
            </div>
            <CubeLesson key={lesson.id} algorithm={lesson.algorithm} targetAlgorithm={lesson.targetAlgorithm} view={lesson.view} focus={lesson.focus} focusTone={lesson.focusTone} before={lesson.before} after={lesson.after} label={`${lesson.focus} example`} />
            <div className="lesson-footer" ref={footerRef}>
              <button className="button secondary" disabled={activeIndex === 0} onClick={() => selectFromFooter(activeIndex - 1)}>← Previous</button>
              <button className={`button ${completed.has(lesson.id) ? 'secondary' : 'primary'}`} onClick={toggleComplete}>{completed.has(lesson.id) ? 'Marked complete ✓' : 'I’ve got this ✓'}</button>
              <button className="button secondary" disabled={activeIndex === LESSONS.length - 1} onClick={() => selectFromFooter(activeIndex + 1)}>Next →</button>
            </div>
          </article>
        </div>
      </section>

      <NotationSection />
      <section className="next-section">
        <p className="eyebrow">What comes next?</p><h2>{allDone ? 'You solved it. Now make it yours.' : 'Build confidence through repetition.'}</h2>
        <div className="next-grid">
          <a href="#/timer"><span className="next-icon lilac">◷</span><b>Time a relaxed solve</b><small>Use a fresh scramble and keep your solve history.</small><i>Open timer →</i></a>
          <a href="#/speed"><span className="next-icon mint">↗</span><b>Start getting faster</b><small>Learn efficient cross, F2L and 2-look last layer.</small><i>See the path →</i></a>
          <a href="#/algorithms"><span className="next-icon yellow">⌘</span><b>Review algorithms</b><small>Search the small set that is worth memorising.</small><i>Open notebook →</i></a>
        </div>
      </section>
    </>
  )
}

function NotationSection() {
  return (
    <section className="notation-section" id="notation">
      <div className="notation-copy"><p className="eyebrow coral">Notation, made human</p><h2>Six letters. Three ways to turn.</h2><p>Each letter names the face you turn. Imagine looking straight at that face: plain means clockwise, a prime means counter-clockwise, and 2 means a half turn.</p></div>
      <div className="notation-grid">{[['U','Up'],['D','Down'],['L','Left'],['R','Right'],['F','Front'],['B','Back']].map(([move, name]) => <div className="notation-face" key={move}><b>{move}</b><span>{name}</span></div>)}</div>
      <div className="turn-types">
        <div><AlgorithmText>R</AlgorithmText><span><b>Clockwise</b><small>Quarter turn</small></span></div>
        <div><AlgorithmText>R'</AlgorithmText><span><b>Counter-clockwise</b><small>Quarter turn back</small></span></div>
        <div><AlgorithmText>R2</AlgorithmText><span><b>Half turn</b><small>Either direction</small></span></div>
      </div>
    </section>
  )
}
