import { describe, expect, it } from 'vitest'

import {
  BASE_MOVES,
  SOLVED,
  applyAlgorithm,
  commutator,
  conjugate,
  diff,
  effectOf,
  effectOfAlgorithm,
  formatMoves,
  invertMoves,
  isPureThreeCycle,
  isSolved,
  parseMoves,
  sequenceToState,
  support,
  supportOverlap,
  type Move,
  type MoveAmount,
} from '../src/cube'

/** All move sequences of a given length, never repeating a face consecutively. */
function sequencesOfLength(length: number): Move[][] {
  if (length === 0) return [[]]
  const result: Move[][] = []
  for (const prefix of sequencesOfLength(length - 1)) {
    const last = prefix[prefix.length - 1]
    for (const face of BASE_MOVES) {
      if (last && last.face === face) continue
      for (const amount of [1, 2, 3] as MoveAmount[]) {
        result.push([...prefix, { face, amount }])
      }
    }
  }
  return result
}

describe('effect reporting', () => {
  it('a solved cube compared with itself reports nothing', () => {
    const effect = diff(SOLVED, SOLVED)
    expect(effect.pieceCount).toBe(0)
    expect(effect.summary).toBe('leaves the cube unchanged')
  })

  it('a single quarter turn disturbs exactly eight pieces', () => {
    // Four corners and four edges — the whole face, minus its immovable centre.
    for (const face of BASE_MOVES) {
      const effect = effectOfAlgorithm(face)
      expect(effect.pieceCount).toBe(8)
      expect(effect.relocated).toHaveLength(8)
    }
  })

  it('a sequence and its inverse disturb the same set of pieces', () => {
    const moves = parseMoves("R U R' U'")
    const forward = support(moves).map((r) => `${r.kind}${r.piece}`).sort()
    const backward = support(invertMoves(moves)).map((r) => `${r.kind}${r.piece}`).sort()
    expect(forward).toEqual(backward)
  })

  it('describes the sexy move exactly', () => {
    // Verified against the engine, which is itself cross-validated against cubejs.
    // Note it twists corners as well as moving them — the twist is why this
    // sequence needs repeating six times to come home.
    const effect = effectOfAlgorithm("R U R' U'")
    expect(effect.pieceCount).toBe(7)
    expect(effect.summary).toBe(
      'Swaps the corners at URF → DFR; swaps the corners at ULB → UBR; ' +
        '3-cycles the edges at UR → FR → UB; and leaves 3 corners twisted on arrival',
    )
  })

  it('recognises a pure edge 3-cycle', () => {
    // The U-perm: three top edges rotate, nothing else in the cube is touched.
    expect(isPureThreeCycle(parseMoves("R U' R U R U R U' R' U' R2"))).toBe(true)
  })

  it('refuses to call a twisting 3-cycle "pure"', () => {
    // Niklas cycles three corners but leaves all three twisted. Calling this
    // pure would be a real error to publish: a solver relying on it would
    // finish the permutation and be baffled by the leftover twists.
    const niklas = parseMoves("R U' L' U R' U' L U")
    const effect = effectOf(niklas)
    expect(effect.pieceCount).toBe(3)
    expect(effect.cycles).toHaveLength(1)
    expect(isPureThreeCycle(niklas)).toBe(false)
    expect(effect.changed.filter((c) => c.reoriented)).toHaveLength(3)
  })

  it('reports T-perm as two swaps and nothing else', () => {
    const effect = effectOfAlgorithm("R U R' U' R' F R2 U' R' U' R U R' F'")
    expect(effect.pieceCount).toBe(4)
    expect(effect.summary).toBe(
      'Swaps the corners at URF → UBR; and swaps the edges at UR → UL',
    )
  })
})

/**
 * The commutator law, established by exhaustive search rather than assertion.
 *
 * This is the mathematical core of the teaching site, so it gets the most
 * rigorous treatment in the suite. Every claim chapter 4 makes about
 * commutators is checked here across the entire space of short sequences.
 */
describe('the commutator law', () => {
  const shortA = [
    ...sequencesOfLength(1),
    ...sequencesOfLength(2),
    ...sequencesOfLength(3),
  ]
  const shortB = [...sequencesOfLength(1), ...sequencesOfLength(2)]

  /**
   * Support sets, computed once per sequence rather than once per pair.
   *
   * The search space is ~1.25M pairs. Recomputing each side's support inside
   * the loop makes the whole suite take a minute; hoisting it out makes the
   * overlap filter a cheap set intersection, so the expensive full-state diff
   * only runs on the handful of pairs that actually pass.
   */
  const supportOf = new Map<readonly Move[], Set<string>>()
  const supportKeys = (moves: readonly Move[]): Set<string> => {
    let cached = supportOf.get(moves)
    if (!cached) {
      cached = new Set(support(moves).map((r) => `${r.kind}${r.piece}`))
      supportOf.set(moves, cached)
    }
    return cached
  }
  const overlapSize = (a: readonly Move[], b: readonly Move[]): number => {
    const setB = supportKeys(b)
    let count = 0
    for (const key of supportKeys(a)) if (setB.has(key)) count++
    return count
  }

  /** Every (a, b) pair whose supports overlap in exactly `size` pieces. */
  const pairsWithOverlap = (size: number): [Move[], Move[]][] => {
    const result: [Move[], Move[]][] = []
    for (const a of shortA) {
      for (const b of shortB) {
        if (overlapSize(a, b) === size) result.push([a, b])
      }
    }
    return result
  }

  it('supportOverlap agrees with the precomputed sets', () => {
    // Guards the optimisation above against drifting from the real function.
    for (const a of sequencesOfLength(2).slice(0, 40)) {
      for (const b of sequencesOfLength(1)) {
        expect(overlapSize(a, b)).toBe(supportOverlap(a, b).length)
      }
    }
  })

  it('[A,B] is the identity when A and B share no pieces', () => {
    const pairs = pairsWithOverlap(0)
    expect(pairs.length).toBeGreaterThan(0)
    for (const [a, b] of pairs) {
      expect(isSolved(sequenceToState(commutator(a, b)))).toBe(true)
    }
  })

  /**
   * The headline result, and a genuinely surprising one: when the two halves of
   * a commutator overlap in exactly one piece, the commutator disturbs exactly
   * three — never two, never four. Across every short sequence pair in the
   * search space this holds without exception.
   *
   * Three is also the floor: parity forbids disturbing only two pieces, so a
   * single-piece overlap produces the smallest effect the cube permits. That is
   * why commutators are *the* tool for building algorithms by hand.
   */
  it('overlapping in one piece disturbs exactly three pieces', () => {
    const pairs = pairsWithOverlap(1)
    expect(pairs.length).toBeGreaterThan(0)
    for (const [a, b] of pairs) {
      const effect = effectOf(commutator(a, b))
      expect(
        effect.pieceCount,
        `[${formatMoves(a)}, ${formatMoves(b)}] disturbed ${effect.pieceCount}`,
      ).toBe(3)
    }
  })

  it('overlapping in two pieces disturbs exactly six', () => {
    const pairs = pairsWithOverlap(2)
    expect(pairs.length).toBeGreaterThan(0)
    for (const [a, b] of pairs) {
      expect(effectOf(commutator(a, b)).pieceCount).toBe(6)
    }
  })

  /**
   * The general bound. |supp([A,B])| <= 3 * |supp(A) ∩ supp(B)| holds for
   * permutation groups generally, and the exact results above are the cases
   * where it is attained. Beyond an overlap of two the bound stops being tight,
   * because the shared pieces start interfering with one another.
   *
   * Checked over the length-1 and length-2 space; the full length-3 space is
   * ~1.25M commutators, which is too slow for every test run.
   */
  it('never disturbs more than three times the overlap', () => {
    const space = [...sequencesOfLength(1), ...sequencesOfLength(2)]
    for (const a of space) {
      for (const b of space) {
        const overlap = overlapSize(a, b)
        const disturbed = effectOf(commutator(a, b)).pieceCount
        expect(
          disturbed,
          `[${formatMoves(a)}, ${formatMoves(b)}] overlap=${overlap} disturbed=${disturbed}`,
        ).toBeLessThanOrEqual(3 * overlap)
      }
    }
  }, 30_000)

  it('finds pure 3-cycles among short commutators', () => {
    // Only overlap-1 pairs can yield a 3-piece effect, so there is no need to
    // examine the rest of the space.
    const pure = new Set<string>()
    for (const [a, b] of pairsWithOverlap(1)) {
      const c = commutator(a, b)
      if (c.length > 0 && c.length <= 8 && isPureThreeCycle(c)) {
        pure.add(formatMoves(c))
      }
    }
    // A concrete, verified example the teaching site can quote with confidence.
    expect(pure.has("U R2 U' L2 U R2 U' L2")).toBe(true)
    expect(pure.size).toBeGreaterThan(10)
  })

  it('a commutator of a sequence with itself is the identity', () => {
    for (const a of sequencesOfLength(2)) {
      expect(isSolved(sequenceToState(commutator(a, a)))).toBe(true)
    }
  })
})

describe('conjugates', () => {
  /**
   * A conjugate preserves the *shape* of an effect while relocating it. If B
   * 3-cycles three pieces, then A B A' also 3-cycles exactly three pieces —
   * possibly different ones. This is what makes "set up, act, undo" work.
   */
  it('preserves how many pieces are disturbed', () => {
    const action = parseMoves("R U' R U R U R U' R' U' R2") // pure edge 3-cycle
    const baseline = effectOf(action).pieceCount
    for (const setup of sequencesOfLength(2)) {
      expect(effectOf(conjugate(setup, action)).pieceCount).toBe(baseline)
    }
  })

  it('preserves the order of the sequence', () => {
    const action = parseMoves("R U R' U'")
    const baseline = effectOf(action)
    for (const setup of sequencesOfLength(1)) {
      const conjugated = effectOf(conjugate(setup, action))
      expect(conjugated.pieceCount).toBe(baseline.pieceCount)
      expect(conjugated.cycles.map((c) => c.positions.length).sort()).toEqual(
        baseline.cycles.map((c) => c.positions.length).sort(),
      )
    }
  })

  it('conjugating by nothing changes nothing', () => {
    const action = parseMoves("R U R' U'")
    expect(formatMoves(conjugate([], action))).toBe(formatMoves(action))
  })

  it('can aim a fixed tool at a different set of pieces', () => {
    // The same 3-cycle, pointed somewhere else by a setup move. The pieces it
    // touches change; the fact that it touches exactly three does not.
    const tool = parseMoves("U R2 U' L2 U R2 U' L2")
    const direct = effectOf(tool)
    const aimed = effectOf(conjugate(parseMoves('F'), tool))
    expect(direct.pieceCount).toBe(3)
    expect(aimed.pieceCount).toBe(3)
    expect(aimed.cycles[0].names).not.toEqual(direct.cycles[0].names)
  })
})

describe('the invariants, demonstrated', () => {
  it('no sequence of turns can swap just two pieces', () => {
    // Exhaustive over all sequences up to length 4. Two-piece effects are not
    // rare here — they are entirely absent, which is the parity law in action.
    for (let length = 1; length <= 4; length++) {
      for (const moves of sequencesOfLength(length)) {
        expect(effectOf(moves).pieceCount).not.toBe(2)
      }
    }
  })

  it('repeating any sequence eventually returns to the start', () => {
    for (const moves of sequencesOfLength(2)) {
      let state = SOLVED
      let steps = 0
      do {
        state = applyAlgorithm(state, formatMoves(moves))
        steps++
      } while (!isSolved(state) && steps <= 1260)
      expect(isSolved(state)).toBe(true)
    }
  })
})
