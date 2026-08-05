/**
 * Core type definitions for the cube model.
 *
 * Two representations coexist, and the distinction matters:
 *
 *  - FACELETS: 54 stickers as seen from outside. This is what a camera produces
 *    and what the Kociemba solver consumes. It is a *view* of the cube.
 *
 *  - CUBIES: 8 corner pieces and 12 edge pieces, each with a position and an
 *    orientation. This is what the cube actually *is*. Centres are omitted
 *    entirely because they never move relative to one another — they are the
 *    fixed frame of reference that gives every other piece its name.
 *
 * Every interesting question ("which pieces did this algorithm move?") is only
 * answerable in the cubie representation. The facelet form cannot distinguish
 * "this piece travelled here" from "this sticker happens to be that colour".
 */

/** The six faces, in Kociemba's canonical order. Facelet indices follow this order. */
export const FACES = ['U', 'R', 'F', 'D', 'L', 'B'] as const
export type Face = (typeof FACES)[number]

/**
 * A sticker colour is identified by the face it belongs to on a solved cube.
 * Using face letters rather than 'red'/'blue' keeps the engine independent of
 * any particular colour scheme — the scanner maps physical colours onto these.
 */
export type Colour = Face

/** The eight corner pieces, named by the three faces they touch. */
export enum Corner {
  URF = 0,
  UFL = 1,
  ULB = 2,
  UBR = 3,
  DFR = 4,
  DLF = 5,
  DBL = 6,
  DRB = 7,
}

/** The twelve edge pieces, named by the two faces they touch. */
export enum Edge {
  UR = 0,
  UF = 1,
  UL = 2,
  UB = 3,
  DR = 4,
  DF = 5,
  DL = 6,
  DB = 7,
  FR = 8,
  FL = 9,
  BL = 10,
  BR = 11,
}

export const CORNER_NAMES = [
  'URF', 'UFL', 'ULB', 'UBR', 'DFR', 'DLF', 'DBL', 'DRB',
] as const

export const EDGE_NAMES = [
  'UR', 'UF', 'UL', 'UB', 'DR', 'DF', 'DL', 'DB', 'FR', 'FL', 'BL', 'BR',
] as const

/**
 * A complete cube state.
 *
 * `cp[i]` answers "which corner piece is sitting in position i?" — NOT "where
 * did piece i go?". This direction is the one that composes cleanly under move
 * multiplication, and getting it backwards is the classic source of cube-engine
 * bugs. Same convention for `ep`.
 *
 * `co[i]` is how many clockwise twists the piece in position i is away from
 * solved (0, 1 or 2). `eo[i]` is whether the piece in position i is flipped
 * (0 or 1).
 */
export interface CubeState {
  readonly cp: readonly number[] // length 8, a permutation of 0..7
  readonly co: readonly number[] // length 8, each 0..2
  readonly ep: readonly number[] // length 12, a permutation of 0..11
  readonly eo: readonly number[] // length 12, each 0..1
}

/** The six face turns, before any modifier is applied. */
export const BASE_MOVES = ['U', 'R', 'F', 'D', 'L', 'B'] as const
export type BaseMove = (typeof BASE_MOVES)[number]

/**
 * A quarter turn clockwise (1), a half turn (2), or a quarter turn
 * anticlockwise (3). Stored as a repeat count so that inversion is just
 * `4 - amount`.
 */
export type MoveAmount = 1 | 2 | 3

export interface Move {
  readonly face: BaseMove
  readonly amount: MoveAmount
}

/** A reference to a specific physical piece, used when describing what moved. */
export type PieceRef =
  | { readonly kind: 'corner'; readonly piece: Corner }
  | { readonly kind: 'edge'; readonly piece: Edge }

/** How a piece was disturbed between two states. */
export interface PieceChange {
  readonly ref: PieceRef
  /** Position index the piece occupied in the "before" state. */
  readonly from: number
  /** Position index it occupies in the "after" state. */
  readonly to: number
  /** True if it ended up in a different slot. */
  readonly moved: boolean
  /** True if its orientation changed (twisted or flipped). */
  readonly reoriented: boolean
}
