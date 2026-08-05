/**
 * Working out what an algorithm actually *does*.
 *
 * This module answers the question the whole project is built around: when I
 * perform this sequence, which physical pieces move, where do they go, and what
 * is left untouched?
 *
 * It serves three consumers at once:
 *   - the app, to grey out irrelevant pieces while showing you a step
 *   - the teaching site, to state precisely what each algorithm does
 *   - the test suite, to *prove* those statements are true
 *
 * That last one is the important one. Hand-written cube documentation is
 * notoriously riddled with small errors, because verifying a claim like "this
 * 3-cycles the corners at URF, UFL and ULB" by hand is tedious and easy to get
 * subtly wrong. Here the claim is computed, so the documentation cannot drift
 * away from the truth.
 */

import { CORNER_NAMES, EDGE_NAMES, type CubeState, type PieceChange, type PieceRef } from './types'
import { SOLVED, invert, multiply } from './cubie'
import { applyMoves, parseMoves } from './moves'
import { type Move } from './types'

/** A cycle of pieces: each is displaced into the next one's slot. */
export interface Cycle {
  readonly kind: 'corner' | 'edge'
  /** Position indices, in cycle order. */
  readonly positions: readonly number[]
  /** Human-readable slot names, in the same order. */
  readonly names: readonly string[]
}

export interface Effect {
  /** Every piece disturbed in any way — relocated, reoriented, or both. */
  readonly changed: readonly PieceChange[]
  /** Pieces that stayed in their slot but got twisted or flipped. */
  readonly reorientedInPlace: readonly PieceChange[]
  /** Pieces that ended up in a different slot. */
  readonly relocated: readonly PieceChange[]
  /** The permutation decomposed into disjoint cycles, ignoring fixed points. */
  readonly cycles: readonly Cycle[]
  /** Total count of disturbed pieces. The headline number. */
  readonly pieceCount: number
  /** A one-line plain-English summary. */
  readonly summary: string
}

/**
 * Compare two states and report which pieces differ.
 *
 * Note this compares *pieces*, not stickers. Two states can look very different
 * facelet-by-facelet while differing by only three pieces, and that difference
 * is the thing worth reporting.
 */
export function diff(before: CubeState, after: CubeState): Effect {
  const changed: PieceChange[] = []

  // Where did each piece sit before, and where does it sit now?
  const cornerBefore = positionOf(before.cp)
  const cornerAfter = positionOf(after.cp)
  const edgeBefore = positionOf(before.ep)
  const edgeAfter = positionOf(after.ep)

  for (let piece = 0; piece < 8; piece++) {
    const from = cornerBefore[piece]
    const to = cornerAfter[piece]
    const moved = from !== to
    const reoriented = before.co[from] !== after.co[to]
    if (moved || reoriented) {
      changed.push({
        ref: { kind: 'corner', piece },
        from,
        to,
        moved,
        reoriented,
      })
    }
  }

  for (let piece = 0; piece < 12; piece++) {
    const from = edgeBefore[piece]
    const to = edgeAfter[piece]
    const moved = from !== to
    const reoriented = before.eo[from] !== after.eo[to]
    if (moved || reoriented) {
      changed.push({
        ref: { kind: 'edge', piece },
        from,
        to,
        moved,
        reoriented,
      })
    }
  }

  const relocated = changed.filter((c) => c.moved)
  const reorientedInPlace = changed.filter((c) => !c.moved && c.reoriented)
  const cycles = [
    ...findCycles(before.cp, after.cp, 'corner', CORNER_NAMES),
    ...findCycles(before.ep, after.ep, 'edge', EDGE_NAMES),
  ]

  return {
    changed,
    relocated,
    reorientedInPlace,
    cycles,
    pieceCount: changed.length,
    summary: describe(cycles, reorientedInPlace, relocated),
  }
}

/** What a sequence does to a solved cube. */
export function effectOf(moves: readonly Move[]): Effect {
  return diff(SOLVED, applyMoves(SOLVED, moves))
}

/** What an algorithm string does to a solved cube. */
export function effectOfAlgorithm(algorithm: string): Effect {
  return effectOf(parseMoves(algorithm))
}

/**
 * The set of pieces a sequence touches — its "support", in group-theory terms.
 *
 * This is the quantity that makes commutators work. Two sequences whose
 * supports overlap in a single piece produce a commutator that disturbs only a
 * handful of pieces; two whose supports overlap heavily produce a mess.
 */
export function support(moves: readonly Move[]): PieceRef[] {
  return effectOf(moves).changed.map((c) => c.ref)
}

/** Pieces touched by both sequences. The smaller this is, the better the commutator. */
export function supportOverlap(a: readonly Move[], b: readonly Move[]): PieceRef[] {
  const keyOf = (r: PieceRef) => `${r.kind}:${r.piece}`
  const inB = new Set(support(b).map(keyOf))
  return support(a).filter((r) => inB.has(keyOf(r)))
}

/**
 * True if the sequence is a pure 3-cycle: exactly three pieces of one kind
 * permuted among themselves, each landing correctly oriented, and nothing else
 * in the cube disturbed at all.
 *
 * The orientation requirement is not a technicality. A sequence that cycles
 * three corners but leaves them twisted is a very different tool from one that
 * cycles them cleanly — the first still needs fixing up afterwards, the second
 * is finished. Checking only the permutation would call both "pure" and quietly
 * make the teaching site wrong.
 *
 * This is the gold standard for a hand-usable algorithm, and it is also the
 * smallest possible non-trivial effect: parity forbids disturbing only two.
 */
export function isPureThreeCycle(moves: readonly Move[]): boolean {
  const effect = effectOf(moves)
  return (
    effect.pieceCount === 3 &&
    effect.cycles.length === 1 &&
    effect.cycles[0].positions.length === 3 &&
    effect.changed.every((c) => !c.reoriented)
  )
}

/** Turn a state back into "which pieces does it disturb", relative to solved. */
export function effectOfState(state: CubeState): Effect {
  return diff(SOLVED, state)
}

/**
 * The sequence-independent difference between two states: the state you would
 * have to apply to `before` to reach `after`.
 */
export function transitionBetween(before: CubeState, after: CubeState): CubeState {
  return multiply(invert(before), after)
}

/** Invert a permutation array: "piece p sits at index positionOf[p]". */
function positionOf(permutation: readonly number[]): number[] {
  const result = new Array<number>(permutation.length)
  for (let slot = 0; slot < permutation.length; slot++) {
    result[permutation[slot]] = slot
  }
  return result
}

/**
 * Decompose the change from one permutation to another into disjoint cycles.
 *
 * Cycle notation is how permutations are actually described in practice: rather
 * than listing all eight corner slots, you say "these three rotate among
 * themselves and everything else stays put".
 */
function findCycles(
  before: readonly number[],
  after: readonly number[],
  kind: 'corner' | 'edge',
  names: readonly string[],
): Cycle[] {
  const n = before.length
  // mapping[slot] = the slot whose piece ends up here
  const beforePos = positionOf(before)
  const mapping = new Array<number>(n)
  for (let slot = 0; slot < n; slot++) {
    mapping[slot] = beforePos[after[slot]]
  }

  const visited = new Array<boolean>(n).fill(false)
  const cycles: Cycle[] = []

  for (let start = 0; start < n; start++) {
    if (visited[start] || mapping[start] === start) {
      visited[start] = true
      continue
    }
    const positions: number[] = []
    let current = start
    while (!visited[current]) {
      visited[current] = true
      positions.push(current)
      current = mapping[current]
    }
    if (positions.length > 1) {
      cycles.push({
        kind,
        positions,
        names: positions.map((p) => names[p]),
      })
    }
  }

  return cycles
}

function describe(
  cycles: readonly Cycle[],
  reorientedInPlace: readonly PieceChange[],
  relocated: readonly PieceChange[],
): string {
  const parts: string[] = []

  for (const cycle of cycles) {
    const length = cycle.positions.length
    const word =
      length === 2 ? 'swaps' : length === 3 ? '3-cycles' : `${length}-cycles`
    parts.push(`${word} the ${cycle.kind}s at ${cycle.names.join(' → ')}`)
  }

  // A piece can be both relocated and left twisted. Reporting only the
  // relocation would understate what the algorithm did — and for a learner
  // deciding whether a step is "finished", the twist is the part that matters.
  const twistedInTransit = relocated.filter((c) => c.reoriented)
  if (twistedInTransit.length > 0) {
    const corners = twistedInTransit.filter((c) => c.ref.kind === 'corner').length
    const edges = twistedInTransit.length - corners
    const bits: string[] = []
    if (corners > 0) bits.push(`${corners} corner${corners === 1 ? '' : 's'} twisted`)
    if (edges > 0) bits.push(`${edges} edge${edges === 1 ? '' : 's'} flipped`)
    parts.push(`leaves ${bits.join(' and ')} on arrival`)
  }

  if (reorientedInPlace.length > 0) {
    const corners = reorientedInPlace.filter((c) => c.ref.kind === 'corner')
    const edges = reorientedInPlace.filter((c) => c.ref.kind === 'edge')
    if (corners.length > 0) {
      const names = corners.map((c) => CORNER_NAMES[c.from]).join(', ')
      parts.push(`twists ${corners.length === 1 ? 'the corner' : 'corners'} at ${names} in place`)
    }
    if (edges.length > 0) {
      const names = edges.map((c) => EDGE_NAMES[c.from]).join(', ')
      parts.push(`flips ${edges.length === 1 ? 'the edge' : 'edges'} at ${names} in place`)
    }
  }

  if (parts.length === 0) return 'leaves the cube unchanged'

  const sentence =
    parts.length === 1
      ? parts[0]
      : `${parts.slice(0, -1).join('; ')}; and ${parts[parts.length - 1]}`

  return sentence.charAt(0).toUpperCase() + sentence.slice(1)
}
