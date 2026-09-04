/**
 * The bridge between 3D space and facelet indices.
 *
 * A cubie sits at integer coordinates in [-1, 0, 1]^3, with +x right, +y up and
 * +z toward the viewer (so +z is the F face). Each of its outward-facing
 * stickers corresponds to exactly one of the 54 facelet indices, and these six
 * formulas are that correspondence.
 *
 * Every formula here is checked in `tests/geometry.test.ts` against the corner
 * and edge tables in `cube/constants.ts` — the same tables the engine uses. If
 * the renderer and the engine ever disagreed about which sticker is which, the
 * app would show a cube that looks solved while the solver insists it is not,
 * which is a maddening bug to track down from the symptom.
 */

import { type Face, type Move, type MoveAmount } from '../cube/types'

export type Axis = 'x' | 'y' | 'z'

export interface StickerFace {
  readonly face: Face
  /** Outward normal in cube space. */
  readonly normal: readonly [number, number, number]
}

export const STICKER_FACES: readonly StickerFace[] = [
  { face: 'U', normal: [0, 1, 0] },
  { face: 'D', normal: [0, -1, 0] },
  { face: 'R', normal: [1, 0, 0] },
  { face: 'L', normal: [-1, 0, 0] },
  { face: 'F', normal: [0, 0, 1] },
  { face: 'B', normal: [0, 0, -1] },
]

/**
 * The facelet index for the sticker on `face` of the cubie at (x, y, z).
 *
 * Each face is read as a 3x3 grid in reading order, viewed head-on from
 * outside. Which way "reading order" runs in world coordinates differs per
 * face, which is the entire content of these six expressions.
 */
export function faceletIndex(face: Face, x: number, y: number, z: number): number {
  switch (face) {
    // Seen from above, with the front face nearest the bottom of the view.
    case 'U':
      return 0 + (z + 1) * 3 + (x + 1)
    // Seen from below, so the rows run the other way.
    case 'D':
      return 27 + (1 - z) * 3 + (x + 1)
    case 'F':
      return 18 + (1 - y) * 3 + (x + 1)
    // Seen from behind, so the columns run the other way.
    case 'B':
      return 45 + (1 - y) * 3 + (1 - x)
    case 'R':
      return 9 + (1 - y) * 3 + (1 - z)
    case 'L':
      return 36 + (1 - y) * 3 + (z + 1)
  }
}

/** Which axis a face turn rotates about, and which slice it takes with it. */
export const FACE_AXIS: Record<string, { axis: Axis; layer: number; sign: number }> = {
  U: { axis: 'y', layer: 1, sign: -1 },
  D: { axis: 'y', layer: -1, sign: 1 },
  R: { axis: 'x', layer: 1, sign: -1 },
  L: { axis: 'x', layer: -1, sign: 1 },
  F: { axis: 'z', layer: 1, sign: -1 },
  B: { axis: 'z', layer: -1, sign: 1 },
}

/** The eight non-centre positions carried by the face about to turn. */
export function pieceKeysForMove(move: Move): ReadonlySet<string> {
  const spec = FACE_AXIS[move.face]
  const axisIndex = spec.axis === 'x' ? 0 : spec.axis === 'y' ? 1 : 2
  const keys = new Set<string>()

  for (const coordinates of cubieCoordinates()) {
    if (coordinates[axisIndex] !== spec.layer) continue
    const piece = pieceAt(...coordinates)
    if (piece && piece.kind !== 'centre') keys.add(`${piece.kind}:${piece.slot}`)
  }

  return keys
}

/**
 * The engine stores an anticlockwise move as three clockwise quarter turns so
 * move composition stays simple. Animation should take the equivalent shortest
 * path instead: one quarter turn in the opposite direction.
 */
export function visualQuarterTurns(amount: MoveAmount): -1 | 1 | 2 {
  return amount === 3 ? -1 : amount
}

/** All 26 visible cubie coordinates — everything but the hidden core. */
export function cubieCoordinates(): [number, number, number][] {
  const result: [number, number, number][] = []
  for (let x = -1; x <= 1; x++) {
    for (let y = -1; y <= 1; y++) {
      for (let z = -1; z <= 1; z++) {
        if (x === 0 && y === 0 && z === 0) continue
        result.push([x, y, z])
      }
    }
  }
  return result
}

/**
 * Which piece, if any, occupies the slot at these coordinates.
 *
 * Used to grey out the pieces an algorithm does not touch. Corners have three
 * non-zero coordinates, edges two, centres one.
 */
export function pieceAt(
  x: number,
  y: number,
  z: number,
): { kind: 'corner' | 'edge' | 'centre'; slot: number } | null {
  const magnitude = Math.abs(x) + Math.abs(y) + Math.abs(z)
  if (magnitude === 3) {
    return { kind: 'corner', slot: CORNER_SLOT_BY_COORD[coordKey(x, y, z)] }
  }
  if (magnitude === 2) {
    return { kind: 'edge', slot: EDGE_SLOT_BY_COORD[coordKey(x, y, z)] }
  }
  if (magnitude === 1) {
    return { kind: 'centre', slot: 0 }
  }
  return null
}

const coordKey = (x: number, y: number, z: number) => `${x},${y},${z}`

/** Corner slots, in the engine's URF..DRB order, as coordinates. */
const CORNER_SLOT_BY_COORD: Record<string, number> = {
  [coordKey(1, 1, 1)]: 0, // URF
  [coordKey(-1, 1, 1)]: 1, // UFL
  [coordKey(-1, 1, -1)]: 2, // ULB
  [coordKey(1, 1, -1)]: 3, // UBR
  [coordKey(1, -1, 1)]: 4, // DFR
  [coordKey(-1, -1, 1)]: 5, // DLF
  [coordKey(-1, -1, -1)]: 6, // DBL
  [coordKey(1, -1, -1)]: 7, // DRB
}

/** Edge slots, in the engine's UR..BR order, as coordinates. */
const EDGE_SLOT_BY_COORD: Record<string, number> = {
  [coordKey(1, 1, 0)]: 0, // UR
  [coordKey(0, 1, 1)]: 1, // UF
  [coordKey(-1, 1, 0)]: 2, // UL
  [coordKey(0, 1, -1)]: 3, // UB
  [coordKey(1, -1, 0)]: 4, // DR
  [coordKey(0, -1, 1)]: 5, // DF
  [coordKey(-1, -1, 0)]: 6, // DL
  [coordKey(0, -1, -1)]: 7, // DB
  [coordKey(1, 0, 1)]: 8, // FR
  [coordKey(-1, 0, 1)]: 9, // FL
  [coordKey(-1, 0, -1)]: 10, // BL
  [coordKey(1, 0, -1)]: 11, // BR
}
