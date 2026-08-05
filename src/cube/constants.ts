/**
 * The lookup tables that tie the cubie model to the 54 facelets.
 *
 * These follow Herbert Kociemba's canonical definitions. Using his exact
 * conventions is deliberate: it lets us hand a facelet string straight to a
 * Kociemba solver with no translation layer, and it means the tables can be
 * checked against a widely-published reference rather than being trusted
 * because they happen to make our own tests pass.
 */

import { type Colour, type Face } from './types'

/**
 * Facelet indices, 0..53, laid out face by face in U R F D L B order with nine
 * stickers each in reading order (top-left to bottom-right, viewing that face
 * head-on with the cube held in its standard orientation).
 *
 *              |U1 U2 U3|
 *              |U4 U5 U6|
 *              |U7 U8 U9|
 *  |L1 L2 L3|  |F1 F2 F3|  |R1 R2 R3|  |B1 B2 B3|
 *  |L4 L5 L6|  |F4 F5 F6|  |R4 R5 R6|  |B4 B5 B6|
 *  |L7 L8 L9|  |F7 F8 F9|  |R7 R8 R9|  |B7 B8 B9|
 *              |D1 D2 D3|
 *              |D4 D5 D6|
 *              |D7 D8 D9|
 */
export const FACELETS_PER_FACE = 9
export const TOTAL_FACELETS = 54

/** Index of the centre sticker of each face. Centres are immovable landmarks. */
export const CENTRE_INDICES: Record<Face, number> = {
  U: 4,
  R: 13,
  F: 22,
  D: 31,
  L: 40,
  B: 49,
}

/**
 * For each corner position, the three facelet indices it owns, listed starting
 * from the U/D sticker and proceeding clockwise as seen from outside the cube.
 *
 * The clockwise ordering is what makes orientation arithmetic work: a corner's
 * orientation is simply how far its U/D sticker has rotated within this triple.
 */
export const CORNER_FACELETS: readonly (readonly [number, number, number])[] = [
  [8, 9, 20],   // URF: U9, R1, F3
  [6, 18, 38],  // UFL: U7, F1, L3
  [0, 36, 47],  // ULB: U1, L1, B3
  [2, 45, 11],  // UBR: U3, B1, R3
  [29, 26, 15], // DFR: D3, F9, R7
  [27, 44, 24], // DLF: D1, L9, F7
  [33, 53, 42], // DBL: D7, B9, L7
  [35, 17, 51], // DRB: D9, R9, B7
]

/** For each edge position, its two facelet indices. */
export const EDGE_FACELETS: readonly (readonly [number, number])[] = [
  [5, 10],  // UR: U6, R2
  [7, 19],  // UF: U8, F2
  [3, 37],  // UL: U4, L2
  [1, 46],  // UB: U2, B2
  [32, 16], // DR: D6, R8
  [28, 25], // DF: D2, F8
  [30, 43], // DL: D4, L8
  [34, 52], // DB: D8, B8
  [23, 12], // FR: F6, R4
  [21, 41], // FL: F4, L6
  [50, 39], // BL: B6, L4
  [48, 14], // BR: B4, R6
]

/**
 * The colours each corner piece carries, in the same clockwise order as
 * CORNER_FACELETS. A corner piece is uniquely identified by its colour set, so
 * this table is what lets the scanner work out which piece it is looking at.
 */
export const CORNER_COLOURS: readonly (readonly [Colour, Colour, Colour])[] = [
  ['U', 'R', 'F'], // URF
  ['U', 'F', 'L'], // UFL
  ['U', 'L', 'B'], // ULB
  ['U', 'B', 'R'], // UBR
  ['D', 'F', 'R'], // DFR
  ['D', 'L', 'F'], // DLF
  ['D', 'B', 'L'], // DBL
  ['D', 'R', 'B'], // DRB
]

/** The colours each edge piece carries, matching EDGE_FACELETS order. */
export const EDGE_COLOURS: readonly (readonly [Colour, Colour])[] = [
  ['U', 'R'], // UR
  ['U', 'F'], // UF
  ['U', 'L'], // UL
  ['U', 'B'], // UB
  ['D', 'R'], // DR
  ['D', 'F'], // DF
  ['D', 'L'], // DL
  ['D', 'B'], // DB
  ['F', 'R'], // FR
  ['F', 'L'], // FL
  ['B', 'L'], // BL
  ['B', 'R'], // BR
]

/**
 * The default physical colour scheme.
 *
 * This is the standard Western scheme held with **white on the bottom** — the
 * usual arrangement rotated a half turn about the front-back axis. White is
 * down rather than up because the solver builds the D layer first, so putting
 * white there makes its output read as the conventional "start with the white
 * cross" that every beginner guide describes.
 *
 * Only the scanner and the renderer consult this. The engine is deliberately
 * colour-agnostic: it names stickers by the face they belong to, so a user with
 * a Japanese-scheme cube can swap this table and nothing else.
 */
export const DEFAULT_SCHEME: Record<Face, string> = {
  U: '#f7d02c', // yellow
  R: '#f28017', // orange
  F: '#00a651', // green
  D: '#fafafa', // white
  L: '#d42b28', // red
  B: '#1565d8', // blue
}

/** Human names for the default scheme, used in instructions and error messages. */
export const DEFAULT_COLOUR_NAMES: Record<Face, string> = {
  U: 'yellow',
  R: 'orange',
  F: 'green',
  D: 'white',
  L: 'red',
  B: 'blue',
}
