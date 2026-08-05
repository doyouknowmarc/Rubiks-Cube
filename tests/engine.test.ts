import { describe, expect, it } from 'vitest'
import { createRequire } from 'node:module'

import {
  SOLVED,
  BASE_MOVES,
  applyAlgorithm,
  applyMoves,
  equals,
  formatMoves,
  invertMoves,
  isSolved,
  multiply,
  invert,
  order,
  parseMoves,
  power,
  randomScramble,
  sequenceToState,
  simplify,
  stateFromString,
  toFaceletString,
  fromFacelets,
  toFacelets,
  SOLVED_FACELET_STRING,
  validate,
  permutationParity,
  CORNER_FACELETS,
  EDGE_FACELETS,
  CENTRE_INDICES,
  CORNER_NAMES,
  EDGE_NAMES,
  FACES,
} from '../src/cube'

const require = createRequire(import.meta.url)
const CubeJS = require('cubejs')

/** Deterministic PRNG so failures reproduce exactly. */
function seededRandom(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0
    return state / 0x100000000
  }
}

describe('move algebra', () => {
  it('every quarter turn has order 4', () => {
    for (const face of BASE_MOVES) {
      expect(order(sequenceToState(parseMoves(face)))).toBe(4)
    }
  })

  it('a move followed by its inverse returns to solved', () => {
    for (const face of BASE_MOVES) {
      for (const suffix of ['', '2', "'"]) {
        const moves = parseMoves(face + suffix)
        const state = applyMoves(applyMoves(SOLVED, moves), invertMoves(moves))
        expect(isSolved(state)).toBe(true)
      }
    }
  })

  it('inverting a random scramble undoes it', () => {
    const random = seededRandom(20260805)
    for (let trial = 0; trial < 200; trial++) {
      const scramble = randomScramble(30, random)
      const scrambled = applyMoves(SOLVED, scramble)
      const restored = applyMoves(scrambled, invertMoves(scramble))
      expect(isSolved(restored)).toBe(true)
    }
  })

  it('invert() agrees with applying the inverse sequence', () => {
    const random = seededRandom(7)
    for (let trial = 0; trial < 200; trial++) {
      const scramble = randomScramble(20, random)
      const state = applyMoves(SOLVED, scramble)
      const viaInvertFn = invert(state)
      const viaSequence = applyMoves(SOLVED, invertMoves(scramble))
      expect(equals(viaInvertFn, viaSequence)).toBe(true)
    }
  })

  it('multiplication is associative', () => {
    const random = seededRandom(99)
    const a = applyMoves(SOLVED, randomScramble(8, random))
    const b = applyMoves(SOLVED, randomScramble(8, random))
    const c = applyMoves(SOLVED, randomScramble(8, random))
    expect(equals(multiply(multiply(a, b), c), multiply(a, multiply(b, c)))).toBe(true)
  })

  it('solved is the identity element', () => {
    const state = applyAlgorithm(SOLVED, "R U R' F' D2 L")
    expect(equals(multiply(state, SOLVED), state)).toBe(true)
    expect(equals(multiply(SOLVED, state), state)).toBe(true)
  })

  // These orders are classic published results. If the move tables were wrong,
  // it would be a remarkable coincidence for all of them to still come out right.
  it.each([
    ["R U R' U'", 6],
    ['R U', 105],
    ['R', 4],
    ['R2', 2],
    ['R L', 4],
    ["F R' F' R", 6],
    ['R U2 D\' B D\'', 1260], // the maximum order of any element of the cube group
  ])('the order of %s is %i', (algorithm, expected) => {
    expect(order(sequenceToState(parseMoves(algorithm)))).toBe(expected)
  })

  it('power() matches repeated multiplication', () => {
    const state = applyAlgorithm(SOLVED, "R U R' U'")
    expect(isSolved(power(state, 6))).toBe(true)
    expect(isSolved(power(state, 3))).toBe(false)
    expect(equals(power(state, -1), invert(state))).toBe(true)
  })
})

describe('notation', () => {
  it('round-trips through parse and format', () => {
    const text = "R U2 F' D L2 B'"
    expect(formatMoves(parseMoves(text))).toBe(text)
  })

  it('accepts the notation variants people actually type', () => {
    const canonical = formatMoves(parseMoves("R' U' F'"))
    for (const variant of ["Ri Ui Fi", "R- U- F-", "R3 U3 F3", "R’ U’ F’"]) {
      expect(formatMoves(parseMoves(variant))).toBe(canonical)
    }
  })

  it('rejects nonsense', () => {
    expect(() => parseMoves('X')).toThrow(/Unrecognised move/)
    expect(() => parseMoves('R5')).toThrow(/Unrecognised modifier/)
  })

  it('simplify cancels adjacent moves', () => {
    expect(formatMoves(simplify(parseMoves("R R'")))).toBe('')
    expect(formatMoves(simplify(parseMoves('R R')))).toBe('R2')
    expect(formatMoves(simplify(parseMoves('R R R')))).toBe("R'")
    expect(formatMoves(simplify(parseMoves('R R R R')))).toBe('')
    // Nested cancellation: the U U' vanishes, exposing R R' which also vanishes.
    expect(formatMoves(simplify(parseMoves("R U U' R'")))).toBe('')
  })

  it('simplify never changes what a sequence does', () => {
    const random = seededRandom(4242)
    for (let trial = 0; trial < 300; trial++) {
      const moves = randomScramble(15, random)
      expect(equals(sequenceToState(moves), sequenceToState(simplify(moves)))).toBe(true)
    }
  })
})

describe('facelets', () => {
  /**
   * A structural check on the lookup tables themselves, independent of any cube
   * logic. The 24 corner slots, 24 edge slots and 6 centres must between them
   * cover all 54 facelets exactly once — no gaps, no collisions. A single
   * transposed digit in either table breaks this immediately, and pinpoints it
   * far more directly than a downstream solve failure would.
   */
  it('the facelet tables partition all 54 stickers exactly once', () => {
    const owner = new Map<number, string>()
    const claim = (index: number, by: string) => {
      const existing = owner.get(index)
      expect(
        existing,
        `facelet ${index} is claimed by both ${existing} and ${by}`,
      ).toBeUndefined()
      owner.set(index, by)
    }

    CORNER_FACELETS.forEach((slot, i) =>
      slot.forEach((f, j) => claim(f, `corner ${CORNER_NAMES[i]}[${j}]`)),
    )
    EDGE_FACELETS.forEach((slot, i) =>
      slot.forEach((f, j) => claim(f, `edge ${EDGE_NAMES[i]}[${j}]`)),
    )
    for (const face of FACES) claim(CENTRE_INDICES[face], `centre ${face}`)

    const missing = Array.from({ length: 54 }, (_, i) => i).filter((i) => !owner.has(i))
    expect(missing, `facelets with no owner: ${missing.join(', ')}`).toEqual([])
    expect(owner.size).toBe(54)
  })

  it('a solved cube reads as nine of each face letter', () => {
    expect(SOLVED_FACELET_STRING).toBe(
      'UUUUUUUUU' + 'RRRRRRRRR' + 'FFFFFFFFF' + 'DDDDDDDDD' + 'LLLLLLLLL' + 'BBBBBBBBB',
    )
  })

  it('round-trips state -> facelets -> state', () => {
    const random = seededRandom(31337)
    for (let trial = 0; trial < 500; trial++) {
      const state = applyMoves(SOLVED, randomScramble(25, random))
      const restored = fromFacelets(toFacelets(state))
      expect(equals(state, restored)).toBe(true)
    }
  })

  it('centres never move', () => {
    const random = seededRandom(11)
    for (let trial = 0; trial < 50; trial++) {
      const facelets = toFaceletString(applyMoves(SOLVED, randomScramble(30, random)))
      expect(facelets[4]).toBe('U')
      expect(facelets[13]).toBe('R')
      expect(facelets[22]).toBe('F')
      expect(facelets[31]).toBe('D')
      expect(facelets[40]).toBe('L')
      expect(facelets[49]).toBe('B')
    }
  })

  it('every colour appears exactly nine times', () => {
    const random = seededRandom(12)
    for (let trial = 0; trial < 50; trial++) {
      const facelets = toFaceletString(applyMoves(SOLVED, randomScramble(30, random)))
      for (const face of BASE_MOVES) {
        expect(facelets.split(face).length - 1).toBe(9)
      }
    }
  })

  it('reports a corner that cannot exist', () => {
    // Paint the URF corner's U sticker green; now it has no U/D sticker at all.
    const facelets = toFacelets(SOLVED)
    facelets[8] = 'F'
    expect(() => fromFacelets(facelets)).toThrow(/no white or yellow sticker/)
  })

  it('reports an edge that cannot exist', () => {
    // U and D on the same edge piece is impossible: they are opposite faces.
    const facelets = toFacelets(SOLVED)
    facelets[10] = 'D'
    expect(() => fromFacelets(facelets)).toThrow(/not a real edge piece/)
  })
})

/**
 * The decisive check. cubejs is an independent, widely-used implementation that
 * happens to share Kociemba's facelet convention, so if our move tables are
 * correct then our facelet output must match its own move-for-move on every
 * scramble. A single transposed index in any table would show up here fast.
 */
describe('cross-validation against cubejs', () => {
  it('matches cubejs on 2000 random scrambles', () => {
    const random = seededRandom(2718281)
    for (let trial = 0; trial < 2000; trial++) {
      const scramble = randomScramble(20, random)
      const algorithm = formatMoves(scramble)

      const reference = new CubeJS()
      reference.move(algorithm)

      expect(toFaceletString(applyMoves(SOLVED, scramble))).toBe(reference.asString())
    }
  })

  it('matches cubejs on each single generator', () => {
    for (const face of BASE_MOVES) {
      for (const suffix of ['', '2', "'"]) {
        const algorithm = face + suffix
        const reference = new CubeJS()
        reference.move(algorithm)
        expect(toFaceletString(applyAlgorithm(SOLVED, algorithm))).toBe(reference.asString())
      }
    }
  })
})

describe('validation', () => {
  it('accepts every reachable state', () => {
    const random = seededRandom(555)
    for (let trial = 0; trial < 500; trial++) {
      const state = applyMoves(SOLVED, randomScramble(30, random))
      expect(validate(state).valid).toBe(true)
    }
  })

  it('rejects a single twisted corner', () => {
    const state = {
      ...SOLVED,
      co: [1, 0, 0, 0, 0, 0, 0, 0],
    }
    const result = validate(state)
    expect(result.valid).toBe(false)
    expect(result.issues.map((i) => i.law)).toContain('corner-orientation')
  })

  it('rejects a single flipped edge', () => {
    const state = {
      ...SOLVED,
      eo: [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    }
    const result = validate(state)
    expect(result.valid).toBe(false)
    expect(result.issues.map((i) => i.law)).toContain('edge-orientation')
  })

  it('rejects swapping exactly two pieces', () => {
    const state = {
      ...SOLVED,
      cp: [1, 0, 2, 3, 4, 5, 6, 7],
    }
    const result = validate(state)
    expect(result.valid).toBe(false)
    expect(result.issues.map((i) => i.law)).toContain('permutation-parity')
  })

  it('accepts a corner swap paired with an edge swap', () => {
    // Two transpositions restore matching parity, so this one IS reachable.
    const state = {
      ...SOLVED,
      cp: [1, 0, 2, 3, 4, 5, 6, 7],
      ep: [1, 0, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
    }
    expect(validate(state).valid).toBe(true)
  })

  it('rejects a duplicated piece', () => {
    const state = {
      ...SOLVED,
      cp: [0, 0, 2, 3, 4, 5, 6, 7],
    }
    const result = validate(state)
    expect(result.valid).toBe(false)
    expect(result.issues.map((i) => i.law)).toContain('corner-permutation')
  })

  it('parity of a quarter turn is odd for both corners and edges', () => {
    // This is the reason the two parities stay locked together.
    for (const face of BASE_MOVES) {
      const state = sequenceToState(parseMoves(face))
      expect(permutationParity(state.cp)).toBe(1)
      expect(permutationParity(state.ep)).toBe(1)
    }
  })

  it('a state built from a valid facelet string validates', () => {
    const state = stateFromString(toFaceletString(applyAlgorithm(SOLVED, "R U R' U' F2 L D")))
    expect(validate(state).valid).toBe(true)
  })
})
