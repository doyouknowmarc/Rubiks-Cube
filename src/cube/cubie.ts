/**
 * The cubie model: cube states as permutations with orientation, and the
 * composition rule that lets moves be combined.
 *
 * Everything the engine can do reduces to two ideas in this file:
 *
 *   1. A cube state is a permutation of 8 corners and 12 edges, plus an
 *      orientation number per piece.
 *   2. Applying a move is *multiplying* two such states together.
 *
 * Because a move is itself just a cube state (the state you reach by doing that
 * move to a solved cube), there is no separate notion of "move" at this layer.
 * A scramble, an algorithm, and a position are all the same kind of object.
 * That is the group structure the teaching site talks about, made concrete.
 */

import { type CubeState } from './types'

export const SOLVED: CubeState = Object.freeze({
  cp: Object.freeze([0, 1, 2, 3, 4, 5, 6, 7]),
  co: Object.freeze([0, 0, 0, 0, 0, 0, 0, 0]),
  ep: Object.freeze([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]),
  eo: Object.freeze([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]),
})

/**
 * The six generators, each expressed as the state a solved cube reaches after
 * one clockwise quarter turn of that face.
 *
 * Reading the corner orientation rows is instructive. U and D are all zeros:
 * turning the top or bottom face slides corners sideways without tilting the
 * U/D sticker off the U/D axis. R, L, F and B all carry nonzero twists,
 * because those turns swing corners around a different axis. This asymmetry is
 * an artefact of measuring orientation against the U/D axis — a choice, not a
 * property of the cube — and it is exactly why Kociemba's phase 1 is defined
 * the way it is.
 */
const MOVE_U: CubeState = {
  cp: [3, 0, 1, 2, 4, 5, 6, 7],
  co: [0, 0, 0, 0, 0, 0, 0, 0],
  ep: [3, 0, 1, 2, 4, 5, 6, 7, 8, 9, 10, 11],
  eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
}

const MOVE_R: CubeState = {
  cp: [4, 1, 2, 0, 7, 5, 6, 3],
  co: [2, 0, 0, 1, 1, 0, 0, 2],
  ep: [8, 1, 2, 3, 11, 5, 6, 7, 4, 9, 10, 0],
  eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
}

const MOVE_F: CubeState = {
  cp: [1, 5, 2, 3, 0, 4, 6, 7],
  co: [1, 2, 0, 0, 2, 1, 0, 0],
  ep: [0, 9, 2, 3, 4, 8, 6, 7, 1, 5, 10, 11],
  eo: [0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0],
}

const MOVE_D: CubeState = {
  cp: [0, 1, 2, 3, 5, 6, 7, 4],
  co: [0, 0, 0, 0, 0, 0, 0, 0],
  ep: [0, 1, 2, 3, 5, 6, 7, 4, 8, 9, 10, 11],
  eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
}

const MOVE_L: CubeState = {
  cp: [0, 2, 6, 3, 4, 1, 5, 7],
  co: [0, 1, 2, 0, 0, 2, 1, 0],
  ep: [0, 1, 10, 3, 4, 5, 9, 7, 8, 2, 6, 11],
  eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
}

const MOVE_B: CubeState = {
  cp: [0, 1, 3, 7, 4, 5, 2, 6],
  co: [0, 0, 1, 2, 0, 0, 2, 1],
  ep: [0, 1, 2, 11, 4, 5, 6, 10, 8, 9, 3, 7],
  eo: [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1],
}

/** The six quarter-turn generators, keyed by face letter. */
export const GENERATORS: Readonly<Record<string, CubeState>> = Object.freeze({
  U: MOVE_U,
  R: MOVE_R,
  F: MOVE_F,
  D: MOVE_D,
  L: MOVE_L,
  B: MOVE_B,
})

/**
 * Compose two states: the result of doing `a`, then `b`.
 *
 * The corner rule reads: whatever ends up in slot i after b came from slot
 * b.cp[i], and that slot held piece a.cp[b.cp[i]] beforehand. Orientations add,
 * modulo 3 for corners and modulo 2 for edges, because twisting a piece by one
 * step and then by another is the same as twisting it by the sum.
 *
 * That the orientations simply *add* is not obvious and is worth pausing on —
 * it is the reason the mod-3 and mod-2 conservation laws hold, and therefore
 * the reason a lone twisted corner is an impossible cube.
 */
export function multiply(a: CubeState, b: CubeState): CubeState {
  const cp = new Array<number>(8)
  const co = new Array<number>(8)
  for (let i = 0; i < 8; i++) {
    const source = b.cp[i]
    cp[i] = a.cp[source]
    co[i] = (a.co[source] + b.co[i]) % 3
  }

  const ep = new Array<number>(12)
  const eo = new Array<number>(12)
  for (let i = 0; i < 12; i++) {
    const source = b.ep[i]
    ep[i] = a.ep[source]
    eo[i] = (a.eo[source] + b.eo[i]) % 2
  }

  return { cp, co, ep, eo }
}

/**
 * The state that undoes `state`.
 *
 * Inverting a permutation means reading it backwards: if slot i holds piece p,
 * then in the inverse, slot p holds piece i. Orientations negate, because
 * undoing a one-step clockwise twist means applying a two-step one.
 */
export function invert(state: CubeState): CubeState {
  const cp = new Array<number>(8)
  const co = new Array<number>(8)
  for (let i = 0; i < 8; i++) {
    cp[state.cp[i]] = i
  }
  for (let i = 0; i < 8; i++) {
    // The orientation belonging to slot i in the inverse is the negation of the
    // orientation the original gave to the slot that now maps back here.
    co[i] = (3 - state.co[cp[i]]) % 3
  }

  const ep = new Array<number>(12)
  const eo = new Array<number>(12)
  for (let i = 0; i < 12; i++) {
    ep[state.ep[i]] = i
  }
  for (let i = 0; i < 12; i++) {
    eo[i] = state.eo[ep[i]]
  }

  return { cp, co, ep, eo }
}

/** Apply a state to itself `n` times. `n` may be zero. */
export function power(state: CubeState, n: number): CubeState {
  if (n < 0) return power(invert(state), -n)
  let result = SOLVED
  for (let i = 0; i < n; i++) result = multiply(result, state)
  return result
}

export function isSolved(state: CubeState): boolean {
  return equals(state, SOLVED)
}

export function equals(a: CubeState, b: CubeState): boolean {
  for (let i = 0; i < 8; i++) {
    if (a.cp[i] !== b.cp[i] || a.co[i] !== b.co[i]) return false
  }
  for (let i = 0; i < 12; i++) {
    if (a.ep[i] !== b.ep[i] || a.eo[i] !== b.eo[i]) return false
  }
  return true
}

/** A stable string key, useful for cycle detection and memoisation. */
export function stateKey(state: CubeState): string {
  return `${state.cp.join('')}|${state.co.join('')}|${state.ep.join(',')}|${state.eo.join('')}`
}

export function cloneState(state: CubeState): CubeState {
  return {
    cp: [...state.cp],
    co: [...state.co],
    ep: [...state.ep],
    eo: [...state.eo],
  }
}

/**
 * How many times a sequence must be repeated to return to the starting
 * position. Every cube sequence has a finite order — there is no way to shuffle
 * forever without eventually coming back round.
 *
 * This is a genuinely surprising fact to most people, and it is the single best
 * demonstration that cube moves form a group rather than just "a way to mess
 * things up". `R U R' U'` has order 6; a random scramble is usually in the
 * dozens or hundreds. The maximum for any sequence on a 3x3 is 1260.
 */
export function order(state: CubeState): number {
  let current = state
  let n = 1
  while (!isSolved(current)) {
    current = multiply(current, state)
    n++
    // 1260 is the proven maximum order of any element of the cube group; going
    // past it means the state itself is corrupt, not that the loop is slow.
    if (n > 1260) {
      throw new Error('State has no finite order — it is not a valid cube state')
    }
  }
  return n
}
