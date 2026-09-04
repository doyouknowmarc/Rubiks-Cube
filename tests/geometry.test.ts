import { describe, expect, it } from 'vitest'

import {
  CENTRE_INDICES,
  CORNER_FACELETS,
  CORNER_NAMES,
  EDGE_FACELETS,
  EDGE_NAMES,
  FACES,
  type Face,
} from '../src/cube'
import {
  STICKER_FACES,
  cubieCoordinates,
  faceletIndex,
  pieceAt,
  pieceKeysForMove,
  visualQuarterTurns,
} from '../src/render/cubeGeometry'

/**
 * The renderer derives sticker colours from 3D position; the engine derives
 * them from piece tables. These tests pin the two together.
 *
 * Without this, a sign error in one of the six formulas would produce a cube
 * that renders plausibly — all the right colours, nine of each — but with two
 * stickers transposed. The app would then draw a "solved" cube the solver
 * rejects, and the cause would be almost invisible by inspection.
 */
describe('3D position to facelet mapping', () => {
  it('animates prime moves as one reverse quarter turn', () => {
    expect(visualQuarterTurns(1)).toBe(1)
    expect(visualQuarterTurns(2)).toBe(2)
    expect(visualQuarterTurns(3)).toBe(-1)
  })

  it('finds the eight movable pieces on every face', () => {
    for (const face of FACES) {
      expect(pieceKeysForMove({ face, amount: 1 }).size).toBe(8)
    }
  })

  it('assigns all 54 facelets exactly once across the 26 cubies', () => {
    const seen = new Map<number, string>()
    for (const [x, y, z] of cubieCoordinates()) {
      for (const { face, normal } of STICKER_FACES) {
        // A cubie only carries a sticker on a face it is actually flush with.
        const outward = normal[0] * x + normal[1] * y + normal[2] * z
        if (outward !== 1) continue
        const index = faceletIndex(face, x, y, z)
        const owner = `${face} at (${x},${y},${z})`
        expect(seen.get(index), `facelet ${index} claimed twice`).toBeUndefined()
        seen.set(index, owner)
      }
    }
    expect(seen.size).toBe(54)
  })

  it('puts each centre where the engine says it is', () => {
    const centreCoord: Record<Face, [number, number, number]> = {
      U: [0, 1, 0],
      D: [0, -1, 0],
      R: [1, 0, 0],
      L: [-1, 0, 0],
      F: [0, 0, 1],
      B: [0, 0, -1],
    }
    for (const face of FACES) {
      const [x, y, z] = centreCoord[face]
      expect(faceletIndex(face, x, y, z)).toBe(CENTRE_INDICES[face])
    }
  })

  /**
   * The decisive check: for every corner slot, the three facelets the renderer
   * computes from its coordinates must be exactly the three the engine lists —
   * as a set, since the two use different orderings.
   */
  it('agrees with the engine on every corner slot', () => {
    for (const [x, y, z] of cubieCoordinates()) {
      const piece = pieceAt(x, y, z)
      if (piece?.kind !== 'corner') continue

      const fromGeometry = STICKER_FACES.filter(
        ({ normal }) => normal[0] * x + normal[1] * y + normal[2] * z === 1,
      ).map(({ face }) => faceletIndex(face, x, y, z))

      expect(fromGeometry).toHaveLength(3)
      expect(
        [...fromGeometry].sort((a, b) => a - b),
        `corner ${CORNER_NAMES[piece.slot]} at (${x},${y},${z})`,
      ).toEqual([...CORNER_FACELETS[piece.slot]].sort((a, b) => a - b))
    }
  })

  it('agrees with the engine on every edge slot', () => {
    for (const [x, y, z] of cubieCoordinates()) {
      const piece = pieceAt(x, y, z)
      if (piece?.kind !== 'edge') continue

      const fromGeometry = STICKER_FACES.filter(
        ({ normal }) => normal[0] * x + normal[1] * y + normal[2] * z === 1,
      ).map(({ face }) => faceletIndex(face, x, y, z))

      expect(fromGeometry).toHaveLength(2)
      expect(
        [...fromGeometry].sort((a, b) => a - b),
        `edge ${EDGE_NAMES[piece.slot]} at (${x},${y},${z})`,
      ).toEqual([...EDGE_FACELETS[piece.slot]].sort((a, b) => a - b))
    }
  })

  it('classifies every cubie by how many faces it shows', () => {
    const counts = { corner: 0, edge: 0, centre: 0 }
    for (const [x, y, z] of cubieCoordinates()) {
      const piece = pieceAt(x, y, z)
      expect(piece).not.toBeNull()
      counts[piece!.kind]++
    }
    expect(counts).toEqual({ corner: 8, edge: 12, centre: 6 })
  })

  it('gives every corner and edge slot a distinct index', () => {
    const corners = new Set<number>()
    const edges = new Set<number>()
    for (const [x, y, z] of cubieCoordinates()) {
      const piece = pieceAt(x, y, z)!
      if (piece.kind === 'corner') corners.add(piece.slot)
      if (piece.kind === 'edge') edges.add(piece.slot)
    }
    expect([...corners].sort((a, b) => a - b)).toEqual([0, 1, 2, 3, 4, 5, 6, 7])
    expect([...edges].sort((a, b) => a - b)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11])
  })
})
