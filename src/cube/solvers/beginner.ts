/**
 * The beginner's layer-by-layer solver.
 *
 * This is the solver the app shows by default, and it is deliberately not the
 * shortest one. A Kociemba solution is around 20 moves and completely opaque:
 * it does not build the cube up in any order a person could follow, and
 * watching it offers no insight into why it works. This solver takes 3-5 times
 * as many moves but every single one belongs to a stage you can name, and every
 * algorithm it uses is one a human could memorise.
 *
 * Two architectural choices are worth explaining.
 *
 * 1. The output is structured, not a move string. Each SolveStep records which
 *    stage it belongs to, which named algorithm was used, and — computed by the
 *    analysis module rather than written by hand — exactly which pieces it
 *    moved. The app renders this; the teaching site quotes it; the tests check
 *    it. One source of truth.
 *
 * 2. The cross and first-layer corners are solved *constructively* (find the
 *    piece, extract it, aim it, insert it) because that is genuinely how the
 *    method is taught — those stages are intuitive and have no fixed algorithm.
 *    The middle and last layers are solved by *searching over named
 *    algorithms*: the solver tries the handful of algorithms a beginner knows,
 *    with setup turns, and keeps whichever makes progress. That mirrors what a
 *    learner actually does at the table, and it is far more robust than
 *    hand-coding a hundred case recognitions.
 */

import {
  type CubeState,
  type Move,
  type PieceChange,
} from '../types'
import { applyMoves, parseMoves, formatMoves, simplify, conjugate } from '../moves'
import { diff } from '../analysis'
import { isSolved } from '../cubie'

export type Stage =
  | 'cross'
  | 'first-layer-corners'
  | 'middle-layer'
  | 'oll-edges'
  | 'oll-corners'
  | 'pll-corners'
  | 'pll-edges'

export interface StageInfo {
  readonly id: Stage
  readonly title: string
  readonly goal: string
}

export const STAGES: readonly StageInfo[] = [
  {
    id: 'cross',
    title: 'The bottom cross',
    goal: 'Place the four bottom edges so each matches both the bottom centre and its side centre.',
  },
  {
    id: 'first-layer-corners',
    title: 'The bottom corners',
    goal: 'Fill in the four bottom corners to complete the first layer.',
  },
  {
    id: 'middle-layer',
    title: 'The middle edges',
    goal: 'Place the four middle-layer edges, completing two thirds of the cube.',
  },
  {
    id: 'oll-edges',
    title: 'The top cross',
    goal: 'Flip the top edges so they all show the top colour, forming a cross.',
  },
  {
    id: 'oll-corners',
    title: 'The top face',
    goal: 'Twist the top corners so the whole top face shows one colour.',
  },
  {
    id: 'pll-corners',
    title: 'Position the top corners',
    goal: 'Slide the top corners into their correct places without twisting them.',
  },
  {
    id: 'pll-edges',
    title: 'Position the top edges',
    goal: 'Cycle the last edges into place. The cube is now solved.',
  },
]

export interface SolveStep {
  readonly stage: Stage
  /** What situation the solver recognised, in plain language. */
  readonly caseName: string
  /** The named algorithm used, where there is one. */
  readonly algorithmName?: string
  readonly moves: readonly Move[]
  readonly stateBefore: CubeState
  readonly stateAfter: CubeState
  /** Computed, never hand-written. */
  readonly piecesAffected: readonly PieceChange[]
  readonly explanation: string
}

export class SolveError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'SolveError'
  }
}

// ---------------------------------------------------------------------------
// Piece indices, named for readability.
// ---------------------------------------------------------------------------

const D_EDGE_SLOTS = [4, 5, 6, 7] as const // DR DF DL DB
const D_CORNER_SLOTS = [4, 5, 6, 7] as const // DFR DLF DBL DRB
const MIDDLE_EDGE_SLOTS = [8, 9, 10, 11] as const // FR FL BL BR
const U_EDGE_SLOTS = [0, 1, 2, 3] as const // UR UF UL UB
const U_CORNER_SLOTS = [0, 1, 2, 3] as const // URF UFL ULB UBR

/** The side face owning each bottom edge slot. */
const D_EDGE_FACE: Record<number, string> = { 4: 'R', 5: 'F', 6: 'L', 7: 'B' }

/** The face that lifts each middle edge into the top layer. */
const MIDDLE_LIFT_FACE: Record<number, string> = { 8: 'R', 9: 'F', 10: 'L', 11: 'B' }

/** The face that pops each bottom corner into the top layer. */
const D_CORNER_POP_FACE: Record<number, string> = { 4: 'R', 5: 'F', 6: 'L', 7: 'B' }

/**
 * Inserting a top edge into the bottom slot directly beneath it.
 *
 * Both variants were found by exhaustive search over the engine rather than
 * copied from a tutorial, and `tests/beginner.test.ts` re-derives them to check
 * they are still the shortest sequences that do the job.
 *
 * When the edge is already the right way up, a half turn drops it straight in.
 * When it is flipped, a half turn would put the wrong sticker on the bottom, so
 * a four-move sequence rolls it in the other way instead.
 */
const CROSS_INSERT: Record<number, { oriented: string; flipped: string }> = {
  4: { oriented: 'R2', flipped: "U F R' F'" }, // DR, from UR
  5: { oriented: 'F2', flipped: "U L F' L'" }, // DF, from UF
  6: { oriented: 'L2', flipped: "U B L' B'" }, // DL, from UL
  7: { oriented: 'B2', flipped: "U R B' R'" }, // DB, from UB
}

/**
 * Dropping a top corner into the bottom slot directly beneath it.
 *
 * Which sequence you need depends on where the corner's bottom-colour sticker
 * is currently pointing, and there are only three possibilities:
 *
 *   - pointing sideways one way  -> a three-move tuck
 *   - pointing sideways the other -> the mirror three-move tuck
 *   - pointing straight up        -> five moves, because the corner has to be
 *                                    rolled over before it can go in
 *
 * Many beginner guides skip this case analysis and instead say "repeat
 * `R U R' U'` until it drops in", which works because that sequence has order
 * six and the corner passes through its solved state on the way round. It is a
 * lovely demonstration of cyclic order, and it is also up to five times longer
 * than necessary — so the solver recognises the case and the teaching site
 * keeps the repeat trick as an illustration.
 *
 * All twelve entries are verified in `tests/beginner.test.ts` by rebuilding the
 * exact position each one claims to handle and checking it solves.
 */
const CORNER_INSERT: readonly {
  slot: number
  /** The face that lifts this corner out of the bottom layer. */
  lift: string
  /** The neighbouring face, used for the mirrored tuck. */
  neighbour: string
}[] = [
  { slot: 4, lift: 'R', neighbour: 'F' }, // DFR, corner waiting at URF
  { slot: 5, lift: 'F', neighbour: 'L' }, // DLF, corner waiting at UFL
  { slot: 6, lift: 'L', neighbour: 'B' }, // DBL, corner waiting at ULB
  { slot: 7, lift: 'B', neighbour: 'R' }, // DRB, corner waiting at UBR
]

/** The insertion for a corner sitting above its slot with orientation `ori`. */
function cornerInsertion(slot: number, ori: number): { algorithm: string; caseName: string } {
  const { lift, neighbour } = CORNER_INSERT.find((c) => c.slot === slot)!
  switch (ori) {
    case 1:
      return {
        algorithm: `${lift} U ${lift}'`,
        caseName: 'Bottom colour faces sideways — tuck it straight in',
      }
    case 2:
      return {
        algorithm: `${neighbour}' U' ${neighbour}`,
        caseName: 'Bottom colour faces the other way — mirrored tuck',
      }
    default:
      return {
        algorithm: `${lift} ${neighbour} ${lift}2 ${neighbour}' ${lift}'`,
        caseName: 'Bottom colour faces straight up — roll it over first',
      }
  }
}

/**
 * The four side faces in clockwise order seen from above, and the middle slot
 * that sits between each adjacent pair. Used to generate the middle-layer
 * insertions for all four slots from one formula instead of four hand-copied
 * algorithms.
 */
const MIDDLE_SLOTS: readonly { slot: number; left: string; right: string }[] = [
  { slot: 8, left: 'F', right: 'R' }, // FR
  { slot: 11, left: 'R', right: 'B' }, // BR
  { slot: 10, left: 'B', right: 'L' }, // BL
  { slot: 9, left: 'L', right: 'F' }, // FL
]

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------

function findEdge(state: CubeState, piece: number): number {
  return state.ep.indexOf(piece)
}

function findCorner(state: CubeState, piece: number): number {
  return state.cp.indexOf(piece)
}

function edgeSolved(state: CubeState, slot: number): boolean {
  return state.ep[slot] === slot && state.eo[slot] === 0
}

function cornerSolved(state: CubeState, slot: number): boolean {
  return state.cp[slot] === slot && state.co[slot] === 0
}

const countBy = <T,>(items: readonly T[], predicate: (item: T) => boolean): number =>
  items.reduce((total, item) => total + (predicate(item) ? 1 : 0), 0)

const crossCount = (s: CubeState) => countBy(D_EDGE_SLOTS, (i) => edgeSolved(s, i))
const firstLayerCount = (s: CubeState) => countBy(D_CORNER_SLOTS, (i) => cornerSolved(s, i))
const middleCount = (s: CubeState) => countBy(MIDDLE_EDGE_SLOTS, (i) => edgeSolved(s, i))
const topEdgesOriented = (s: CubeState) => countBy(U_EDGE_SLOTS, (i) => s.eo[i] === 0)
const topCornersOriented = (s: CubeState) => countBy(U_CORNER_SLOTS, (i) => s.co[i] === 0)
const topCornersPlaced = (s: CubeState) => countBy(U_CORNER_SLOTS, (i) => s.cp[i] === i)
const topEdgesPlaced = (s: CubeState) => countBy(U_EDGE_SLOTS, (i) => s.ep[i] === i)

/** A recorder that applies moves and logs a step, keeping the two in sync. */
class Recorder {
  readonly steps: SolveStep[] = []
  constructor(public state: CubeState) {}

  apply(
    stage: Stage,
    moves: readonly Move[],
    caseName: string,
    explanation: string,
    algorithmName?: string,
  ): void {
    if (moves.length === 0) return
    const stateBefore = this.state
    const stateAfter = applyMoves(stateBefore, moves)
    this.state = stateAfter
    this.steps.push({
      stage,
      caseName,
      algorithmName,
      moves,
      stateBefore,
      stateAfter,
      piecesAffected: diff(stateBefore, stateAfter).changed,
      explanation,
    })
  }

  applyAlgorithm(
    stage: Stage,
    algorithm: string,
    caseName: string,
    explanation: string,
    algorithmName?: string,
  ): void {
    this.apply(stage, parseMoves(algorithm), caseName, explanation, algorithmName)
  }
}

/** `U`, `U2`, `U'` and doing nothing — the setups available at every stage. */
const U_SETUPS: readonly { moves: Move[]; label: string }[] = [
  { moves: [], label: '' },
  { moves: parseMoves('U'), label: 'U' },
  { moves: parseMoves('U2'), label: 'U2' },
  { moves: parseMoves("U'"), label: "U'" },
]

interface Candidate {
  readonly name: string
  readonly moves: Move[]
  readonly description: string
}

/**
 * Search for a short combination of known algorithms that improves the stage.
 *
 * Rather than recognising a hundred cases by hand, the solver does what a
 * learner does: try the algorithms you know, with a setup turn in front, and
 * see which one helps. Breadth-first over up to `maxDepth` applications means
 * it will find the answer even in the cases where no single algorithm makes
 * immediate progress — which is exactly the situation that stumps beginners.
 *
 * `guard` rejects any line that damages work from an earlier stage, so the
 * search can never "improve" the top layer by wrecking the bottom.
 */
function searchStage(
  start: CubeState,
  candidates: readonly Candidate[],
  progress: (state: CubeState) => number,
  guard: (state: CubeState) => boolean,
  maxDepth: number,
): { moves: Move[]; used: Candidate[] } | null {
  const target = progress(start)
  interface Node {
    state: CubeState
    moves: Move[]
    used: Candidate[]
  }
  let frontier: Node[] = [{ state: start, moves: [], used: [] }]

  for (let depth = 0; depth < maxDepth; depth++) {
    const next: Node[] = []
    for (const node of frontier) {
      for (const candidate of candidates) {
        const state = applyMoves(node.state, candidate.moves)
        if (!guard(state)) continue
        const child: Node = {
          state,
          moves: [...node.moves, ...candidate.moves],
          used: [...node.used, candidate],
        }
        if (progress(state) > target) return { moves: child.moves, used: child.used }
        next.push(child)
      }
    }
    frontier = next
  }
  return null
}

// ---------------------------------------------------------------------------
// Stage 1 — the bottom cross
// ---------------------------------------------------------------------------

function solveCross(recorder: Recorder): void {
  for (const slot of D_EDGE_SLOTS) {
    if (edgeSolved(recorder.state, slot)) continue

    const piece = slot
    let position = findEdge(recorder.state, piece)

    // Step 1: get the piece into the top layer, where it can be aimed.
    if (D_EDGE_SLOTS.includes(position as 4 | 5 | 6 | 7)) {
      // Already on the bottom, but in the wrong slot or upside down. A half
      // turn of that side lifts it straight to the top. Crucially, a half turn
      // touches only one bottom edge, so any cross pieces already solved stay
      // solved.
      const face = D_EDGE_FACE[position]
      recorder.applyAlgorithm(
        'cross',
        `${face}2`,
        'Edge is on the bottom but wrong',
        `The ${edgeName(piece)} edge is already on the bottom layer but in the wrong place or flipped. ` +
          `A half turn of ${face} lifts it to the top without touching the other bottom edges.`,
      )
    } else if (MIDDLE_EDGE_SLOTS.includes(position as 8 | 9 | 10 | 11)) {
      // In the middle layer. Turning the side face lifts it, but that also
      // drags a bottom edge up with it — so turn it back afterwards. The U turn
      // in between parks our piece somewhere the restoring turn cannot reach.
      const face = MIDDLE_LIFT_FACE[position]
      recorder.applyAlgorithm(
        'cross',
        `${face} U ${face}'`,
        'Edge is in the middle layer',
        `The ${edgeName(piece)} edge is stuck in the middle layer. Turning ${face} lifts it out, ` +
          `the U turn parks it out of the way, and ${face}' puts the bottom layer back as it was.`,
      )
    }

    // Step 2: aim it. Spin the top until the piece is directly above its home.
    position = findEdge(recorder.state, piece)
    const above = slot - 4 // UR/UF/UL/UB sit above DR/DF/DL/DB respectively
    const turns = (above - position + 4) % 4
    if (turns !== 0) {
      recorder.applyAlgorithm(
        'cross',
        `U${turns === 1 ? '' : turns === 2 ? '2' : "'"}`,
        'Line the edge up with its slot',
        `Spin the top layer until the ${edgeName(piece)} edge sits directly above where it belongs.`,
      )
    }

    // Step 3: drop it in, the right way up.
    const flipped = recorder.state.eo[above] === 1
    const insert = CROSS_INSERT[slot]
    recorder.applyAlgorithm(
      'cross',
      flipped ? insert.flipped : insert.oriented,
      flipped ? 'Edge is above its slot but flipped' : 'Edge is above its slot, correct way up',
      flipped
        ? `The edge is in the right place but the wrong way round, so a half turn would put the ` +
            `wrong colour on the bottom. This four-move sequence rolls it in the other way instead.`
        : `The edge is lined up and the right way up, so a half turn drops it straight into place.`,
    )

    if (!edgeSolved(recorder.state, slot)) {
      throw new SolveError(`Failed to solve the ${edgeName(piece)} edge of the cross`)
    }
  }
}

// ---------------------------------------------------------------------------
// Stage 2 — the bottom corners
// ---------------------------------------------------------------------------

function solveFirstLayerCorners(recorder: Recorder): void {
  for (const slot of D_CORNER_SLOTS) {
    if (cornerSolved(recorder.state, slot)) continue

    const piece = slot
    let position = findCorner(recorder.state, piece)

    // Step 1: if it is stuck in the bottom layer, pop it out to the top.
    if (D_CORNER_SLOTS.includes(position as 4 | 5 | 6 | 7)) {
      const face = D_CORNER_POP_FACE[position]
      recorder.applyAlgorithm(
        'first-layer-corners',
        `${face} U ${face}'`,
        'Corner is in the bottom layer but wrong',
        `The ${cornerName(piece)} corner is on the bottom already but in the wrong slot or twisted. ` +
          `${face} lifts it out, U moves it aside, and ${face}' restores everything else.`,
      )
      position = findCorner(recorder.state, piece)
    }

    // Step 2: aim it — spin the top until it sits directly above its slot.
    const above = slot - 4
    const turns = (above - position + 4) % 4
    if (turns !== 0) {
      recorder.applyAlgorithm(
        'first-layer-corners',
        `U${turns === 1 ? '' : turns === 2 ? '2' : "'"}`,
        'Line the corner up over its slot',
        `Spin the top until the ${cornerName(piece)} corner is directly above the slot it belongs in.`,
      )
    }

    // Step 3: drop it in, choosing the sequence that matches which way the
    // corner's bottom-colour sticker is currently pointing.
    const orientation = recorder.state.co[above]
    const { algorithm, caseName } = cornerInsertion(slot, orientation)
    recorder.applyAlgorithm(
      'first-layer-corners',
      algorithm,
      caseName,
      orientation === 0
        ? `The bottom colour is pointing up, so the corner cannot simply be tucked in — it has to ` +
            `be rolled out, turned over and brought back.`
        : `The bottom colour is already pointing out to the side, so a three-move tuck takes the ` +
            `corner out of the top, round, and into its slot the right way up.`,
      'Corner insertion',
    )

    if (!cornerSolved(recorder.state, slot)) {
      throw new SolveError(
        `Failed to insert the ${cornerName(piece)} corner (orientation ${orientation})`,
      )
    }
  }
}

// ---------------------------------------------------------------------------
// Stage 3 — the middle layer
// ---------------------------------------------------------------------------

/**
 * The middle-layer insertions, generated from one formula for all four slots.
 *
 * Writing these out by hand four times is how symmetry mistakes get in. Each
 * slot sits between two adjacent side faces; the sequence to bring an edge down
 * from the top depends only on which pair, and on which of the two directions
 * it needs to go.
 */
function middleLayerCandidates(): Candidate[] {
  const candidates: Candidate[] = []
  for (const { slot, left, right } of MIDDLE_SLOTS) {
    for (const setup of U_SETUPS) {
      candidates.push({
        name: `Insert right into ${edgeName(slot)}`,
        moves: simplify([
          ...setup.moves,
          ...parseMoves(`U ${right} U' ${right}' U' ${left}' U ${left}`),
        ]),
        description:
          `Send the edge down into the ${edgeName(slot)} slot, turning it to the right. ` +
          `The top layer gets churned up in the process, which is fine — it is solved last.`,
      })
      candidates.push({
        name: `Insert left into ${edgeName(slot)}`,
        moves: simplify([
          ...setup.moves,
          ...parseMoves(`U' ${left}' U ${left} U ${right} U' ${right}'`),
        ]),
        description:
          `Send the edge down into the ${edgeName(slot)} slot, turning it to the left. ` +
          `This is the mirror image of the right-hand insertion.`,
      })
    }
  }
  return candidates
}

function solveMiddleLayer(recorder: Recorder): void {
  const candidates = middleLayerCandidates()
  // Nothing in this stage may disturb the first layer.
  const guard = (s: CubeState) => crossCount(s) === 4 && firstLayerCount(s) === 4

  let safety = 0
  while (middleCount(recorder.state) < 4) {
    if (++safety > 12) {
      throw new SolveError('Middle layer did not converge')
    }
    // Depth 2 lets the solver eject a wrongly-placed edge and then insert the
    // right one, which is the case where a single algorithm cannot help.
    const found = searchStage(recorder.state, candidates, middleCount, guard, 2)
    if (!found) throw new SolveError('No middle-layer insertion made progress')

    let index = 0
    for (const candidate of found.used) {
      const isEject = index === 0 && found.used.length > 1
      recorder.apply(
        'middle-layer',
        candidate.moves,
        isEject ? 'Evict an edge that is in the wrong middle slot' : candidate.name,
        isEject
          ? `There is no usable edge waiting in the top layer, so the same insertion is used in ` +
              `reverse: it kicks the wrong edge out of its slot and up to the top, where it can be ` +
              `aimed properly on the next go.`
          : candidate.description,
        candidate.name,
      )
      index++
    }
  }
}

// ---------------------------------------------------------------------------
// Stage 4 — the top cross
// ---------------------------------------------------------------------------

const OLL_EDGE_ALGORITHM = "F R U R' U' F'"

function solveTopCross(recorder: Recorder): void {
  const candidates: Candidate[] = U_SETUPS.map((setup) => ({
    name: 'Top-cross algorithm',
    moves: simplify([...setup.moves, ...parseMoves(OLL_EDGE_ALGORITHM)]),
    description:
      `${OLL_EDGE_ALGORITHM} flips top edges without touching anything below. Applied to a dot it ` +
      `makes a line, applied to a line it makes the cross — so at most three goes are ever needed.`,
  }))
  const guard = (s: CubeState) =>
    crossCount(s) === 4 && firstLayerCount(s) === 4 && middleCount(s) === 4

  let safety = 0
  while (topEdgesOriented(recorder.state) < 4) {
    if (++safety > 6) throw new SolveError('Top cross did not converge')
    const found = searchStage(recorder.state, candidates, topEdgesOriented, guard, 3)
    if (!found) throw new SolveError('No top-cross algorithm made progress')
    for (const candidate of found.used) {
      recorder.apply(
        'oll-edges',
        candidate.moves,
        describeTopEdges(recorder.state),
        candidate.description,
        'Top cross',
      )
    }
  }
}

function describeTopEdges(state: CubeState): string {
  switch (topEdgesOriented(state)) {
    case 0:
      return 'Dot — no top edges are flipped up yet'
    case 2:
      return 'Line or L shape — two top edges are already up'
    default:
      return 'Almost there'
  }
}

// ---------------------------------------------------------------------------
// Stage 5 — the top face
// ---------------------------------------------------------------------------

const SUNE = "R U R' U R U2 R'"
const ANTI_SUNE = "R U2 R' U' R U' R'"

function solveTopFace(recorder: Recorder): void {
  const candidates: Candidate[] = []
  for (const setup of U_SETUPS) {
    candidates.push({
      name: 'Sune',
      moves: simplify([...setup.moves, ...parseMoves(SUNE)]),
      description:
        `Sune (${SUNE}) twists three top corners one way and leaves the fourth alone. ` +
        `Repeat it, spinning the top between goes, and every corner comes up.`,
    })
    candidates.push({
      name: 'Anti-Sune',
      moves: simplify([...setup.moves, ...parseMoves(ANTI_SUNE)]),
      description:
        `Anti-Sune (${ANTI_SUNE}) is Sune's mirror: it twists the same three corners the other way.`,
    })
  }
  const guard = (s: CubeState) =>
    crossCount(s) === 4 &&
    firstLayerCount(s) === 4 &&
    middleCount(s) === 4 &&
    topEdgesOriented(s) === 4

  let safety = 0
  while (topCornersOriented(recorder.state) < 4) {
    if (++safety > 8) throw new SolveError('Top face did not converge')
    const found = searchStage(recorder.state, candidates, topCornersOriented, guard, 3)
    if (!found) throw new SolveError('No Sune variant made progress')
    for (const candidate of found.used) {
      recorder.apply(
        'oll-corners',
        candidate.moves,
        `${topCornersOriented(recorder.state)} of 4 top corners already facing up`,
        candidate.description,
        candidate.name,
      )
    }
  }
}

// ---------------------------------------------------------------------------
// Stage 6 — position the top corners
// ---------------------------------------------------------------------------

/** Both A-perms: pure corner 3-cycles that disturb nothing else whatsoever. */
const A_PERM_CLOCKWISE = "R' F R' B2 R F' R' B2 R2"
const A_PERM_ANTICLOCKWISE = "R B' R F2 R' B R F2 R2"

function solveTopCornerPositions(recorder: Recorder): void {
  const candidates: Candidate[] = []
  for (const setup of U_SETUPS) {
    candidates.push({
      name: 'Corner 3-cycle',
      moves: simplify([...setup.moves, ...parseMoves(A_PERM_CLOCKWISE)]),
      description:
        `A pure 3-cycle: it rotates three top corners between their slots and changes absolutely ` +
        `nothing else — no twists, no edges, nothing below. That purity is what makes it safe to ` +
        `use this late in the solve.`,
    })
    candidates.push({
      name: 'Corner 3-cycle (reverse)',
      moves: simplify([...setup.moves, ...parseMoves(A_PERM_ANTICLOCKWISE)]),
      description: `The same pure 3-cycle running the other way round.`,
    })
  }
  // A plain top turn is allowed here: the top edges are not placed yet, so
  // rotating the whole top layer costs nothing and is often all that is needed.
  for (const setup of U_SETUPS.slice(1)) {
    candidates.push({
      name: `Turn the top (${setup.label})`,
      moves: setup.moves,
      description: `Spin the whole top layer to line the corners up with their slots.`,
    })
  }

  const guard = (s: CubeState) =>
    crossCount(s) === 4 &&
    firstLayerCount(s) === 4 &&
    middleCount(s) === 4 &&
    topEdgesOriented(s) === 4 &&
    topCornersOriented(s) === 4

  let safety = 0
  while (topCornersPlaced(recorder.state) < 4) {
    if (++safety > 8) throw new SolveError('Top corner positioning did not converge')
    const found = searchStage(recorder.state, candidates, topCornersPlaced, guard, 3)
    if (!found) throw new SolveError('No corner 3-cycle made progress')
    for (const candidate of found.used) {
      recorder.apply(
        'pll-corners',
        candidate.moves,
        `${topCornersPlaced(recorder.state)} of 4 top corners already home`,
        candidate.description,
        candidate.name,
      )
    }
  }
}

// ---------------------------------------------------------------------------
// Stage 7 — position the top edges
// ---------------------------------------------------------------------------

const U_PERM_A = "R U' R U R U R U' R' U' R2"
const U_PERM_B = "R2 U R U R' U' R' U' R' U R'"

function solveTopEdgePositions(recorder: Recorder): void {
  // The corners are already home, so a bare top turn would undo them. Every
  // candidate here is *conjugated* — set up, act, undo the setup — which aims
  // the 3-cycle at different edges while leaving the corners untouched.
  const candidates: Candidate[] = []
  for (const setup of U_SETUPS) {
    candidates.push({
      name: 'Edge 3-cycle',
      moves: conjugate(setup.moves, parseMoves(U_PERM_A)),
      description:
        `A pure edge 3-cycle, aimed by setting up with a top turn and undoing it afterwards. ` +
        `The setup and its undo cancel out everywhere except on the pieces the algorithm moved — ` +
        `which is precisely how a conjugate points a fixed tool at a new target.`,
    })
    candidates.push({
      name: 'Edge 3-cycle (reverse)',
      moves: conjugate(setup.moves, parseMoves(U_PERM_B)),
      description: `The same pure edge 3-cycle running the other way.`,
    })
  }

  const guard = (s: CubeState) =>
    crossCount(s) === 4 &&
    firstLayerCount(s) === 4 &&
    middleCount(s) === 4 &&
    topEdgesOriented(s) === 4 &&
    topCornersOriented(s) === 4 &&
    topCornersPlaced(s) === 4

  let safety = 0
  while (topEdgesPlaced(recorder.state) < 4) {
    if (++safety > 8) throw new SolveError('Top edge positioning did not converge')
    const found = searchStage(recorder.state, candidates, topEdgesPlaced, guard, 3)
    if (!found) throw new SolveError('No edge 3-cycle made progress')
    for (const candidate of found.used) {
      recorder.apply(
        'pll-edges',
        candidate.moves,
        `${topEdgesPlaced(recorder.state)} of 4 top edges already home`,
        candidate.description,
        candidate.name,
      )
    }
  }
}

// ---------------------------------------------------------------------------
// Entry point
// ---------------------------------------------------------------------------

/**
 * Solve a cube the way a person would, and explain every step.
 *
 * Throws SolveError if a stage cannot be completed. That should be impossible
 * for a valid cube — `validate()` is the right place to catch bad input — so if
 * it ever fires it means a genuine bug rather than a user error.
 */
export function solveBeginner(state: CubeState): SolveStep[] {
  const recorder = new Recorder(state)

  solveCross(recorder)
  solveFirstLayerCorners(recorder)
  solveMiddleLayer(recorder)
  solveTopCross(recorder)
  solveTopFace(recorder)
  solveTopCornerPositions(recorder)
  solveTopEdgePositions(recorder)

  if (!isSolved(recorder.state)) {
    throw new SolveError('Solver finished all stages but the cube is not solved')
  }
  return recorder.steps
}

/** Every move of a solution, flattened and tidied. */
export function solutionMoves(steps: readonly SolveStep[]): Move[] {
  return simplify(steps.flatMap((step) => [...step.moves]))
}

/** The whole solution as one algorithm string. */
export function solutionAlgorithm(steps: readonly SolveStep[]): string {
  return formatMoves(solutionMoves(steps))
}

/** Group the steps by stage, for a staged UI. */
export function stepsByStage(
  steps: readonly SolveStep[],
): { info: StageInfo; steps: SolveStep[] }[] {
  return STAGES.map((info) => ({
    info,
    steps: steps.filter((step) => step.stage === info.id),
  })).filter((group) => group.steps.length > 0)
}

function edgeName(index: number): string {
  return ['UR', 'UF', 'UL', 'UB', 'DR', 'DF', 'DL', 'DB', 'FR', 'FL', 'BL', 'BR'][index]
}

function cornerName(index: number): string {
  return ['URF', 'UFL', 'ULB', 'UBR', 'DFR', 'DLF', 'DBL', 'DRB'][index]
}
