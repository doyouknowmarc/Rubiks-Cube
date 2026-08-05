/**
 * Move notation: parsing, formatting, and the algebraic constructions that the
 * teaching site is built around.
 *
 * Standard Singmaster notation. `R` is a clockwise quarter turn of the right
 * face, `R'` its inverse, `R2` a half turn. Clockwise is always judged looking
 * *at* the face from outside the cube — which is why `L` and `R` appear to go
 * opposite ways when you watch the whole cube.
 */

import { BASE_MOVES, type BaseMove, type Move, type MoveAmount, type CubeState } from './types'
import { GENERATORS, SOLVED, multiply, invert } from './cubie'

const BASE_MOVE_SET = new Set<string>(BASE_MOVES)

/** Render one move in standard notation. */
export function formatMove(move: Move): string {
  return move.face + (move.amount === 1 ? '' : move.amount === 2 ? '2' : "'")
}

/** Render a sequence as a space-separated algorithm string. */
export function formatMoves(moves: readonly Move[]): string {
  return moves.map(formatMove).join(' ')
}

/**
 * Parse an algorithm string into moves.
 *
 * Accepts the notations people actually write: `R'`, a curly apostrophe (which
 * phone keyboards insert automatically and which otherwise produces a baffling
 * parse error), `Ri` and `R-` for inverses, and optional whitespace or commas
 * between moves.
 */
export function parseMoves(input: string): Move[] {
  const moves: Move[] = []
  const tokens = input
    // U+2019 right single quote, U+2018 left single quote, U+2032 prime,
    // backtick, U+00B4 acute — every character that gets typed meaning "'".
    .replace(/[’‘′`´]/g, "'")
    .replace(/[,]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter((t) => t.length > 0)

  for (const token of tokens) {
    const face = token[0]?.toUpperCase()
    if (!face || !BASE_MOVE_SET.has(face)) {
      throw new Error(`Unrecognised move "${token}" — expected one of ${BASE_MOVES.join(', ')}`)
    }
    const suffix = token.slice(1)
    let amount: MoveAmount
    switch (suffix) {
      case '':
      case '1':
        amount = 1
        break
      case '2':
        amount = 2
        break
      case "'":
      case 'i':
      case 'I':
      case '3':
      case '-':
        amount = 3
        break
      default:
        throw new Error(`Unrecognised modifier "${suffix}" in move "${token}"`)
    }
    moves.push({ face: face as BaseMove, amount })
  }
  return moves
}

/** The single move that undoes this one. */
export function invertMove(move: Move): Move {
  return { face: move.face, amount: ((4 - move.amount) % 4 || 1) as MoveAmount }
}

/**
 * The sequence that undoes this one: reverse the order, invert each move.
 *
 * Both halves matter. Reversing alone is not enough — undoing "socks then
 * shoes" means "shoes off, then socks off", not "socks off, then shoes off".
 */
export function invertMoves(moves: readonly Move[]): Move[] {
  return [...moves].reverse().map(invertMove)
}

/** Turn a move into the cube state it produces from solved. */
export function moveToState(move: Move): CubeState {
  const generator = GENERATORS[move.face]
  let result = generator
  for (let i = 1; i < move.amount; i++) {
    result = multiply(result, generator)
  }
  return result
}

/** Apply one move to a state. */
export function applyMove(state: CubeState, move: Move): CubeState {
  return multiply(state, moveToState(move))
}

/** Apply a sequence of moves to a state, in order. */
export function applyMoves(state: CubeState, moves: readonly Move[]): CubeState {
  let result = state
  for (const move of moves) result = applyMove(result, move)
  return result
}

/** The state a sequence produces starting from solved. */
export function sequenceToState(moves: readonly Move[]): CubeState {
  return applyMoves(SOLVED, moves)
}

/** Convenience: parse and apply in one step. */
export function applyAlgorithm(state: CubeState, algorithm: string): CubeState {
  return applyMoves(state, parseMoves(algorithm))
}

/**
 * Collapse redundant moves: merge runs on the same face and drop no-ops.
 *
 * `R R` becomes `R2`; `R R'` vanishes entirely. Only adjacent moves are
 * considered, so this will not spot that `R U U' R'` cancels — that needs the
 * repeated application the loop below performs.
 */
export function simplify(moves: readonly Move[]): Move[] {
  let current = [...moves]
  let changed = true

  while (changed) {
    changed = false
    const next: Move[] = []
    for (const move of current) {
      const previous = next[next.length - 1]
      if (previous && previous.face === move.face) {
        const total = (previous.amount + move.amount) % 4
        next.pop()
        if (total !== 0) {
          next.push({ face: move.face, amount: total as MoveAmount })
        }
        changed = true
      } else {
        next.push(move)
      }
    }
    current = next
  }

  return current
}

/**
 * The commutator [A, B] = A B A' B'.
 *
 * This is the central construction in cube theory and the direct answer to
 * "how do I move three pieces and leave everything else alone?".
 *
 * The mechanism: do A, do B, then undo A and undo B. If A and B disturbed
 * completely separate parts of the cube, the two undos would cancel everything
 * and you would be back where you started. The interesting case is when A and B
 * overlap in just *one* piece. Then A' cannot fully undo A, because B has
 * quietly swapped out one of the pieces A was holding. Everything outside the
 * overlap still cancels perfectly — but that single piece is left displaced,
 * and the cube is disturbed in a tiny, controllable way.
 *
 * Nearly every algorithm in the beginner method is a commutator wearing a
 * disguise.
 */
export function commutator(a: readonly Move[], b: readonly Move[]): Move[] {
  return simplify([...a, ...b, ...invertMoves(a), ...invertMoves(b)])
}

/**
 * The conjugate A B A' — "set up, act, undo the setup".
 *
 * A commutator is a tool that works in one fixed spot on the cube. A conjugate
 * is how you aim it somewhere else: shift the pieces you care about into the
 * spot where your tool works (A), fire the tool (B), then put everything back
 * (A'). The tool's effect travels with the pieces; the disruption from A does
 * not, because A' erases it.
 *
 * Commutators give you a small effect. Conjugates let you point it anywhere.
 * Together they generate every solvable position.
 */
export function conjugate(setup: readonly Move[], action: readonly Move[]): Move[] {
  return simplify([...setup, ...action, ...invertMoves(setup)])
}

/** Count quarter turns, the usual "how long is this algorithm" metric (QTM). */
export function quarterTurnCount(moves: readonly Move[]): number {
  return moves.reduce((sum, m) => sum + (m.amount === 2 ? 2 : 1), 0)
}

/** Count moves where a half turn counts as one (HTM / face turn metric). */
export function faceTurnCount(moves: readonly Move[]): number {
  return moves.length
}

/** Build a random-move scramble. Never generates two moves on the same face in a row. */
export function randomScramble(length = 25, random: () => number = Math.random): Move[] {
  const moves: Move[] = []
  let lastFace: BaseMove | null = null
  while (moves.length < length) {
    const face = BASE_MOVES[Math.floor(random() * BASE_MOVES.length)]
    if (face === lastFace) continue
    const amount = ((Math.floor(random() * 3) + 1) as MoveAmount)
    moves.push({ face, amount })
    lastFace = face
  }
  return moves
}

/** A uniformly random *state* (not a random move sequence). Always solvable. */
export function randomState(random: () => number = Math.random): CubeState {
  return sequenceToState(randomScramble(40, random))
}

export { invert }
