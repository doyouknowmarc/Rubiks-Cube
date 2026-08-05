/**
 * The bridge between what a camera sees (54 stickers) and what the cube is
 * (20 pieces).
 *
 * Going from cubies to facelets is straightforward bookkeeping. Going the other
 * way is where the real work happens: you have to *recognise* each piece from
 * its colours, and a scan with even one mis-read sticker will describe a piece
 * that does not exist. That failure is caught here and reported precisely,
 * rather than being allowed to become a baffling "unsolvable cube" later.
 */

import {
  CORNER_COLOURS,
  CORNER_FACELETS,
  EDGE_COLOURS,
  EDGE_FACELETS,
  TOTAL_FACELETS,
  CENTRE_INDICES,
} from './constants'
import { FACES, type Colour, type CubeState, type Face } from './types'
import { SOLVED } from './cubie'

/** A scanned cube: 54 colours, indexed by facelet position. */
export type Facelets = Colour[]

export class FaceletError extends Error {
  /** Facelet indices that could not be made sense of, for highlighting in the UI. */
  readonly indices: number[]

  constructor(message: string, indices: number[] = []) {
    super(message)
    this.name = 'FaceletError'
    this.indices = indices
  }
}

/** Render a state as its 54-character facelet string, e.g. "UUUUUUUUURRR...". */
export function toFaceletString(state: CubeState): string {
  return toFacelets(state).join('')
}

/** Render a state as an array of 54 colours. */
export function toFacelets(state: CubeState): Facelets {
  const facelets = new Array<Colour>(TOTAL_FACELETS)

  // Centres are fixed by definition — they are the reference frame.
  for (const face of FACES) {
    facelets[CENTRE_INDICES[face]] = face
  }

  for (let position = 0; position < 8; position++) {
    const piece = state.cp[position]
    const orientation = state.co[position]
    for (let sticker = 0; sticker < 3; sticker++) {
      // The piece's sticker `sticker` lands on the facelet that is `orientation`
      // steps clockwise from where it would sit if the piece were untwisted.
      const target = CORNER_FACELETS[position][(sticker + orientation) % 3]
      facelets[target] = CORNER_COLOURS[piece][sticker]
    }
  }

  for (let position = 0; position < 12; position++) {
    const piece = state.ep[position]
    const orientation = state.eo[position]
    for (let sticker = 0; sticker < 2; sticker++) {
      const target = EDGE_FACELETS[position][(sticker + orientation) % 2]
      facelets[target] = EDGE_COLOURS[piece][sticker]
    }
  }

  return facelets
}

/** Parse a 54-character facelet string into a colour array. */
export function parseFaceletString(input: string): Facelets {
  const cleaned = input.replace(/\s+/g, '').toUpperCase()
  if (cleaned.length !== TOTAL_FACELETS) {
    throw new FaceletError(
      `Expected ${TOTAL_FACELETS} facelets, got ${cleaned.length}`,
    )
  }
  const valid = new Set<string>(FACES)
  const bad: number[] = []
  const facelets = new Array<Colour>(TOTAL_FACELETS)
  for (let i = 0; i < TOTAL_FACELETS; i++) {
    const char = cleaned[i]
    if (!valid.has(char)) {
      bad.push(i)
    } else {
      facelets[i] = char as Colour
    }
  }
  if (bad.length > 0) {
    throw new FaceletError(
      `Facelet string contains characters outside ${FACES.join('')}`,
      bad,
    )
  }
  return facelets
}

/**
 * Recognise the pieces in a scanned cube and build the cubie state.
 *
 * Corners: exactly one of a corner's three stickers is U or D on a real cube
 * (no corner touches both, and none avoids both). Finding that sticker tells
 * you the piece's orientation immediately — it is how far round the triple it
 * has rotated. The other two colours, read clockwise from it, then identify
 * which of the eight pieces it is.
 *
 * Edges: no such landmark exists for the four middle-layer edges, so instead we
 * try both readings of the colour pair and take whichever matches a real piece.
 *
 * Throws FaceletError, carrying the offending facelet indices, if any slot does
 * not hold a piece that exists.
 */
export function fromFacelets(facelets: Facelets): CubeState {
  if (facelets.length !== TOTAL_FACELETS) {
    throw new FaceletError(`Expected ${TOTAL_FACELETS} facelets, got ${facelets.length}`)
  }

  const cp = new Array<number>(8).fill(-1)
  const co = new Array<number>(8).fill(0)
  const ep = new Array<number>(12).fill(-1)
  const eo = new Array<number>(12).fill(0)

  for (let position = 0; position < 8; position++) {
    const slot = CORNER_FACELETS[position]

    let orientation = -1
    for (let i = 0; i < 3; i++) {
      const colour = facelets[slot[i]]
      if (colour === 'U' || colour === 'D') {
        orientation = i
        break
      }
    }
    if (orientation === -1) {
      throw new FaceletError(
        `The corner at ${cornerLabel(position)} has no white or yellow sticker — ` +
          `every corner must have exactly one.`,
        [...slot],
      )
    }

    const first = facelets[slot[(orientation + 1) % 3]]
    const second = facelets[slot[(orientation + 2) % 3]]
    const piece = CORNER_COLOURS.findIndex((c) => c[1] === first && c[2] === second)
    if (piece === -1) {
      throw new FaceletError(
        `The corner at ${cornerLabel(position)} reads as ` +
          `${facelets[slot[orientation]]}/${first}/${second}, which is not a real corner piece.`,
        [...slot],
      )
    }

    cp[position] = piece
    co[position] = orientation
  }

  for (let position = 0; position < 12; position++) {
    const slot = EDGE_FACELETS[position]
    const a = facelets[slot[0]]
    const b = facelets[slot[1]]

    let piece = EDGE_COLOURS.findIndex((c) => c[0] === a && c[1] === b)
    if (piece !== -1) {
      ep[position] = piece
      eo[position] = 0
      continue
    }

    piece = EDGE_COLOURS.findIndex((c) => c[1] === a && c[0] === b)
    if (piece !== -1) {
      ep[position] = piece
      eo[position] = 1
      continue
    }

    throw new FaceletError(
      `The edge at ${edgeLabel(position)} reads as ${a}/${b}, ` +
        `which is not a real edge piece.`,
      [...slot],
    )
  }

  return { cp, co, ep, eo }
}

/** Parse a facelet string straight into a state. */
export function stateFromString(input: string): CubeState {
  return fromFacelets(parseFaceletString(input))
}

/** The facelet string of a solved cube: "UUUUUUUUURRRRRRRRR..." */
export const SOLVED_FACELET_STRING = toFaceletString(SOLVED)

function cornerLabel(position: number): string {
  return ['URF', 'UFL', 'ULB', 'UBR', 'DFR', 'DLF', 'DBL', 'DRB'][position]
}

function edgeLabel(position: number): string {
  return ['UR', 'UF', 'UL', 'UB', 'DR', 'DF', 'DL', 'DB', 'FR', 'FL', 'BL', 'BR'][position]
}

/**
 * Which face each facelet index belongs to. Handy for rendering the unfolded
 * net and for reporting scan errors in human terms.
 */
export function faceOfFacelet(index: number): Face {
  return FACES[Math.floor(index / 9)]
}
