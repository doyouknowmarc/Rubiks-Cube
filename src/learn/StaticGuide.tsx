import {
  DEFAULT_SCHEME,
  SOLVED,
  applyMoves,
  formatMove,
  parseMoves,
  type Colour,
  type CubeState,
  type Move,
} from '../cube'
import { CubeView, type CubeViewPreset } from '../render/CubeView'

interface GuideAlgorithm {
  label: string
  moves: string
  note?: string
}

interface GuideStep {
  number: string
  id: string
  title: string
  short: string
  goal: string
  instructions: readonly string[]
  hold: string
  algorithms: readonly GuideAlgorithm[]
  state: CubeState
  view: CubeViewPreset
  pattern?: readonly (Colour | null)[]
  patternLabel?: string
  checkpoint: string
  warning?: string
}

const stateAfter = (algorithm: string) => applyMoves(SOLVED, parseMoves(algorithm))

const DAISY = stateAfter('F2 R2 B2 L2')
const WHITE_CROSS = stateAfter("R U R' U L' U' L U2")
const WHITE_LAYER = stateAfter("U R U' R' U' F' U F U2 U' L' U L U F U' F'")
const TWO_LAYERS = stateAfter("R U R' U R U2 R'")
const YELLOW_CROSS = stateAfter("R U2 R' U' R U' R'")
const MATCHED_EDGES = stateAfter("U R U' L' U R' U' L")
const POSITIONED_CORNERS: CubeState = { ...SOLVED, co: [1, 2, 0, 0, 0, 0, 0, 0] }

const DAISY_PATTERN: readonly (Colour | null)[] = [null, 'D', null, 'D', 'U', 'D', null, 'D', null]
const WHITE_CROSS_PATTERN: readonly (Colour | null)[] = [null, 'D', null, 'D', 'D', 'D', null, 'D', null]
const WHITE_FACE_PATTERN: readonly Colour[] = Array<Colour>(9).fill('D')
const YELLOW_CROSS_PATTERN: readonly (Colour | null)[] = [null, 'U', null, 'U', 'U', 'U', null, 'U', null]
const YELLOW_FACE_PATTERN: readonly Colour[] = Array<Colour>(9).fill('U')

const STEPS: readonly GuideStep[] = [
  {
    number: '01', id: 'daisy', title: 'Make the white daisy', short: 'White daisy',
    goal: 'Bring the four white edge stickers around the yellow centre. Do not worry about matching the side colours yet.',
    instructions: [
      'Find a white edge: a piece with exactly two colours.',
      'Turn the face holding that edge until the white sticker reaches the top.',
      'Keep already placed petals out of the way and repeat until there are four.',
    ],
    hold: 'Keep the yellow centre facing upward.',
    algorithms: [
      { label: 'Side petal', moves: 'R', note: 'A single turn may lift it.' },
      { label: 'Petal underneath', moves: 'R2', note: 'A half turn brings it straight up.' },
      { label: 'Blocked petal', moves: "F U' R", note: 'Move it aside, then lift it.' },
    ],
    state: DAISY, view: 'top', pattern: DAISY_PATTERN, patternLabel: 'Target from above',
    checkpoint: 'Four white edges surround the yellow centre like flower petals.',
  },
  {
    number: '02', id: 'white-cross', title: 'Turn the daisy into a white cross', short: 'White cross',
    goal: 'Move each white petal to the white face while matching its second colour with the side centre.',
    instructions: [
      'Look at the side colour of one white petal.',
      'Turn only the top until that colour lines up with the same-coloured centre.',
      'Turn the matching side twice. Repeat for the other three petals.',
    ],
    hold: 'Yellow stays on top while you match; the white cross forms underneath.',
    algorithms: [{ label: 'Example: matched on the right', moves: 'R2', note: 'Use F2, L2 or B2 on the other sides.' }],
    state: WHITE_CROSS, view: 'bottom', pattern: WHITE_CROSS_PATTERN, patternLabel: 'White cross underneath',
    checkpoint: 'The white plus is complete and every side edge matches its centre.',
  },
  {
    number: '03', id: 'white-corners', title: 'Complete the white layer', short: 'White corners',
    goal: 'Place each white corner between the three centres that match its colours.',
    instructions: [
      'Find a corner with white and identify its two other colours.',
      'Put that corner below its destination at the front-right.',
      'Repeat the four-move sequence until the corner twists into place, then find the next corner.',
    ],
    hold: 'Turn the cube over: white faces upward. Keep the target corner at the bottom-front-right.',
    algorithms: [{ label: 'Repeat until the corner is solved', moves: "R' D' R D" }],
    state: WHITE_LAYER, view: 'bottom', pattern: WHITE_FACE_PATTERN, patternLabel: 'Finished first face',
    checkpoint: 'The white face is solid and the top row of every side matches its centre.',
  },
  {
    number: '04', id: 'middle-layer', title: 'Solve the middle layer', short: 'Middle layer',
    goal: 'Insert the four top edges that do not contain yellow into the middle row.',
    instructions: [
      'Return to white on the bottom. Find a top edge without yellow.',
      'Match its front sticker to the front centre to make an upside-down T.',
      'Check whether the other colour belongs on the right or left, then use that sequence.',
    ],
    hold: 'White faces down. The matched T faces toward you.',
    algorithms: [
      { label: 'Edge goes right', moves: "U R U' R' U' F' U F" },
      { label: 'Edge goes left', moves: "U' L' U L U F U' F'" },
    ],
    state: TWO_LAYERS, view: 'side',
    checkpoint: 'The bottom two rows of all four side faces are solved.',
    warning: 'No usable edge on top? Use either sequence once to eject a wrong middle edge, then insert it correctly.',
  },
  {
    number: '05', id: 'yellow-cross', title: 'Make the yellow cross', short: 'Yellow cross',
    goal: 'Turn the four yellow edge stickers upward without disturbing the first two layers.',
    instructions: [
      'Ignore the yellow corners. Look only at the four top edge stickers.',
      'Name the shape: a dot, an L or a line. For an L, hold it like a small corner at the back-left. For a line, hold it horizontally.',
      'Perform the sequence and look again. A line needs it once, an L twice and a dot three times.',
    ],
    hold: 'White stays on the bottom and yellow stays on top.',
    algorithms: [{ label: 'Dot → L → line → cross', moves: "F R U R' U' F'", note: 'Between repeats, turn only the top layer so the new L or line sits in the right spot.' }],
    state: YELLOW_CROSS, view: 'top', pattern: YELLOW_CROSS_PATTERN, patternLabel: 'Target from above',
    checkpoint: 'All four yellow edges point upward. Side colours may still be wrong.',
  },
  {
    number: '06', id: 'match-edges', title: 'Match the yellow edges', short: 'Match edges',
    goal: 'Move the yellow cross edges until their side stickers match all four side centres.',
    instructions: [
      'Turn the top until at least two edges match the centres below them. That is always possible.',
      'Two neighbouring edges wrong? Hold them at the front and on the left, then run the sequence once. It swaps exactly those two.',
      'Two opposite edges wrong? Run the sequence once from any side, turn U until two neighbours are wrong, then run it again.',
    ],
    hold: 'Keep yellow upward. The two edges to swap sit at the front and on the left.',
    algorithms: [{ label: 'Swap the front and left top edges', moves: "R U R' U R U2 R' U", note: 'The final U belongs to the sequence. Without it the edges look wrong even when the swap worked.' }],
    state: MATCHED_EDGES, view: 'top', pattern: YELLOW_CROSS_PATTERN, patternLabel: 'Edges stay yellow-up',
    checkpoint: 'Each top edge agrees with the centre directly beneath it.',
  },
  {
    number: '07', id: 'position-corners', title: 'Put yellow corners in the right places', short: 'Place corners',
    goal: 'Each corner must sit between its three matching centres. It does not need to point upward yet.',
    instructions: [
      'Find one corner whose three colours belong where it sits, even if it is twisted.',
      'Hold that correct corner at the front-right, on top. The sequence keeps it there and moves the other three around it.',
      'Perform the sequence, check, and repeat once more if needed. Keep the same corner at the front-right.',
    ],
    hold: 'Do not turn the top just to find a nicer angle; the matched edges must stay aligned.',
    algorithms: [{ label: 'Cycle three corners', moves: "U R U' L' U R' U' L", note: 'The edges you matched in step 6 are not touched.' }],
    state: POSITIONED_CORNERS, view: 'top',
    checkpoint: 'Every yellow corner contains the three colours of its surrounding centres.',
    warning: 'No corner in the right place? Run the sequence once from any side. Afterwards exactly one corner is correct, or all four are.',
  },
  {
    number: '08', id: 'twist-corners', title: 'Twist the corners and finish', short: 'Finish',
    goal: 'Turn each correctly positioned corner until yellow faces upward. The cube will look temporarily broken—keep going.',
    instructions: [
      'Put an unsolved yellow corner at the top-front-right.',
      'Repeat the four moves until yellow points upward—usually two or four times.',
      'Turn only U to bring the next unsolved corner to that spot. Repeat for every corner.',
    ],
    hold: 'Keep the same front face for this entire step. Never rotate the whole cube.',
    algorithms: [{ label: 'Repeat on each corner', moves: "R' D' R D" }],
    state: SOLVED, view: 'top', pattern: YELLOW_FACE_PATTERN, patternLabel: 'Finished top face',
    checkpoint: 'All six faces are solid. Your cube is solved.',
    warning: 'Always finish all four moves—even when the corner already looks correct halfway through.',
  },
]

export function StaticGuide() {
  return (
    <div className="static-guide">
      <section className="static-guide-hero">
        <div>
          <p className="eyebrow coral">A picture-first beginner method</p>
          <h1>Solve your cube<br /><em>in 8 clear steps.</em></h1>
          <p>Keep this page beside you and work downward. Each step shows what to look for, how to hold the cube, and every turn in order.</p>
          <div className="hero-actions">
            <a className="button primary large" href="#step-01">Start with the daisy</a>
            <a className="button secondary large" href="#/practice">Open guided practice</a>
          </div>
        </div>
        <div className="guide-map" aria-label="Eight guide steps">
          {STEPS.map((step) => <a key={step.id} href={`#step-${step.number}`}><span>{step.number}</span><b>{step.short}</b></a>)}
        </div>
      </section>

      <section className="cube-basics" id="notation">
        <div className="basics-heading"><p className="eyebrow">Before step one</p><h2>Read the cube, then the moves</h2><p>Centres define each face. Edges carry two colours. Corners carry three. A letter names the face to turn while you look directly at that face.</p></div>
        <div className="piece-types">
          <div><CubePieceIcon count={1} /><span><b>Centre</b><small>Never changes position</small></span></div>
          <div><CubePieceIcon count={2} /><span><b>Edge</b><small>Two coloured stickers</small></span></div>
          <div><CubePieceIcon count={3} /><span><b>Corner</b><small>Three coloured stickers</small></span></div>
        </div>
        <div className="notation-cheat">
          <MovePicture move={{ face: 'R', amount: 1 }} />
          <MovePicture move={{ face: 'R', amount: 3 }} />
          <MovePicture move={{ face: 'R', amount: 2 }} />
          <div className="notation-copy-mini"><b>Plain</b><span>clockwise</span><b>Prime ′</b><span>counter-clockwise</span><b>2</b><span>half turn</span></div>
        </div>
      </section>

      <div className="static-steps">
        {STEPS.map((step) => <GuideStepCard step={step} key={step.id} />)}
      </div>

      <section className="guide-finish">
        <p className="eyebrow">You made it</p><h2>Solved once.<br /><em>Remembered forever.</em></h2>
        <p>Repeat the eight steps slowly until you no longer need the page. When you want the cube to move with you, switch to guided practice.</p>
        <a className="button dark large" href="#/practice">Practise interactively</a>
      </section>
    </div>
  )
}

function GuideStepCard({ step }: { step: GuideStep }) {
  return (
    <section className="static-step" id={`step-${step.number}`}>
      <aside className="static-step-number"><span>{step.number}</span><small>of 08</small></aside>
      <div className="static-step-content">
        <p className="eyebrow">{step.short}</p><h2>{step.title}</h2><p className="static-step-goal">{step.goal}</p>
        <div className="static-instructions">
          {step.instructions.map((instruction, index) => <div key={instruction}><span>{index + 1}</span><p>{instruction}</p></div>)}
        </div>
        <div className="static-hold"><b>Hold the cube</b><p>{step.hold}</p></div>
        {step.warning && <div className="static-warning"><b>When it looks unusual</b><p>{step.warning}</p></div>}
      </div>
      <div className="static-step-visual">
        <div className="static-cube-picture">
          <CubeView state={step.state} view={step.view} interactive={false} />
          <span>Target after step {Number(step.number)}</span>
        </div>
        {step.pattern && <FacePattern stickers={step.pattern} label={step.patternLabel ?? 'Target pattern'} />}
        <div className="checkpoint"><span>✓</span><p><b>Checkpoint</b>{step.checkpoint}</p></div>
      </div>
      <div className="static-algorithms">
        {step.algorithms.map((algorithm) => (
          <div className="static-algorithm" key={`${step.id}-${algorithm.label}`}>
            <div className="static-algorithm-head"><span>{algorithm.label}</span><code>{algorithm.moves}</code></div>
            <MoveStrip algorithm={algorithm.moves} />
            {algorithm.note && <p>{algorithm.note}</p>}
          </div>
        ))}
      </div>
    </section>
  )
}

function MoveStrip({ algorithm }: { algorithm: string }) {
  return <div className="move-picture-strip" aria-label={`Moves: ${algorithm}`}>{parseMoves(algorithm).map((move, index) => <MovePicture move={move} key={`${formatMove(move)}-${index}`} />)}</div>
}

function MovePicture({ move }: { move: Move }) {
  const arrow = move.amount === 1 ? '↻' : move.amount === 3 ? '↺' : '180°'
  return (
    <div className="move-picture" aria-label={formatMove(move)}>
      <div style={{ '--move-colour': DEFAULT_SCHEME[move.face] } as React.CSSProperties}>{Array.from({ length: 9 }, (_, index) => <i key={index}>{index === 4 ? move.face : ''}</i>)}</div>
      <b>{arrow}</b><code>{formatMove(move)}</code>
    </div>
  )
}

function FacePattern({ stickers, label }: { stickers: readonly (Colour | null)[]; label: string }) {
  return (
    <div className="face-pattern-wrap"><div className="face-pattern">{stickers.map((colour, index) => <i className={colour ? '' : 'unknown'} style={colour ? { background: DEFAULT_SCHEME[colour] } : undefined} key={index} />)}</div><span>{label}</span></div>
  )
}

function CubePieceIcon({ count }: { count: number }) {
  return <span className={`piece-icon count-${count}`} aria-hidden="true">{Array.from({ length: count }, (_, index) => <i key={index} />)}</span>
}
