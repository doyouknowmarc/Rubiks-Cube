import { describe, expect, it } from 'vitest'

import {
  SOLVED,
  applyAlgorithm,
  isSolved,
  parseMoves,
  type CubeState,
} from '../src/cube'
import { WALKTHROUGH_CHAPTERS } from '../src/learn/walkthrough'
import { type AlgorithmCase } from '../src/learn/types'

/**
 * Rebuilding the exact position each walkthrough case claims to handle.
 *
 * `tests/learn.test.ts` checks what an algorithm does in the abstract — how many
 * pieces it disturbs, whether it is pure. That is not enough for a how-to guide.
 * "F2 drops the white-green edge into place" is not a claim about piece counts;
 * it is a claim that *from this specific position*, this algorithm reaches a
 * specific goal. The only way to check it is to build the position and run it.
 *
 * Each scenario below is keyed by the `verify` string on the case, so a case in
 * the guide with no matching scenario fails the coverage test at the bottom.
 */

/** Piece indices, named for readability. */
const DR = 4, DF = 5, DL = 6, DB = 7
const FR = 8, FL = 9
const UR = 0, UF = 1, UL = 2, UB = 3
const URF = 0, UFL = 1, ULB = 2, UBR = 3
const DFR = 4, DLF = 5, DBL = 6, DRB = 7

const D_EDGES = [DR, DF, DL, DB]
const D_CORNERS = [DFR, DLF, DBL, DRB]
const MIDDLE_EDGES = [FR, FL, 10, 11]

function mutate(changes: Partial<{
  cp: number[]; co: number[]; ep: number[]; eo: number[]
}>): CubeState {
  return {
    cp: changes.cp ?? [...SOLVED.cp],
    co: changes.co ?? [...SOLVED.co],
    ep: changes.ep ?? [...SOLVED.ep],
    eo: changes.eo ?? [...SOLVED.eo],
  }
}

/** Swap two edge slots, optionally flipping the piece that lands in `a`. */
function edgeSwap(a: number, b: number, flipAtA = false): CubeState {
  const ep = [...SOLVED.ep]
  const eo = [...SOLVED.eo]
  ep[a] = b
  ep[b] = a
  eo[a] = flipAtA ? 1 : 0
  eo[b] = 0
  return mutate({ ep, eo })
}

/** Swap two corner slots, giving the piece landing in `a` orientation `ori`. */
function cornerSwap(a: number, b: number, ori: number): CubeState {
  const cp = [...SOLVED.cp]
  const co = [...SOLVED.co]
  cp[a] = b
  cp[b] = a
  co[a] = ori
  co[b] = 0
  return mutate({ cp, co })
}

const crossDone = (s: CubeState) => D_EDGES.every((i) => s.ep[i] === i && s.eo[i] === 0)
const firstLayerDone = (s: CubeState) =>
  crossDone(s) && D_CORNERS.every((i) => s.cp[i] === i && s.co[i] === 0)
const middleDone = (s: CubeState) => MIDDLE_EDGES.every((i) => s.ep[i] === i && s.eo[i] === 0)
const topEdgesUp = (s: CubeState) => [UR, UF, UL, UB].filter((i) => s.eo[i] === 0).length
const topCornersUp = (s: CubeState) => [URF, UFL, ULB, UBR].filter((i) => s.co[i] === 0).length

interface Scenario {
  /** The position the reader is looking at. */
  readonly before: CubeState
  /** What must be true afterwards. */
  readonly goal: (after: CubeState, before: CubeState) => boolean
  /** Shown when it fails. */
  readonly describe: string
}

const SCENARIOS: Record<string, Scenario> = {
  // --- the white cross ------------------------------------------------------
  'cross-upright': {
    // White-green edge waiting at the top-front, white on top.
    before: edgeSwap(UF, DF, false),
    goal: crossDone,
    describe: 'white-green edge at top-front, white up -> bottom-front solved',
  },
  'cross-flipped': {
    // Same slot, but turned over: white on the front face instead of on top.
    before: edgeSwap(UF, DF, true),
    goal: crossDone,
    describe: 'white-green edge at top-front, flipped -> bottom-front solved',
  },
  'cross-from-middle': {
    // Stuck in the front-right middle slot, with the bottom cross already done
    // except for the slot this edge belongs in.
    before: edgeSwap(FR, DF, false),
    goal: (after, before) =>
      // It must reach the top layer, and every cross edge that was already
      // solved must still be solved.
      [UR, UF, UL, UB].includes(after.ep.indexOf(DF)) &&
      D_EDGES.filter((i) => before.ep[i] === i && before.eo[i] === 0).every(
        (i) => after.ep[i] === i && after.eo[i] === 0,
      ),
    describe: 'white-green edge in the middle layer -> lifted to the top, cross preserved',
  },
  'cross-eject': {
    // The white-green edge is sitting in the bottom-RIGHT slot, which is not its
    // home. The guide's algorithm acts on the face the edge is currently under,
    // so this scenario must match that face — the earlier version of this test
    // put the piece at the bottom-right and then applied a front turn, which is
    // exactly the imprecision the guide has now been corrected for.
    before: edgeSwap(DR, DF, false),
    goal: (after, before) =>
      [UR, UF, UL, UB].includes(after.ep.indexOf(DF)) &&
      D_EDGES.filter((i) => before.ep[i] === i && before.eo[i] === 0).every(
        (i) => after.ep[i] === i && after.eo[i] === 0,
      ),
    describe: 'white-green edge in the bottom-right slot -> lifted to the top by R2',
  },

  // --- the white corners ----------------------------------------------------
  // Orientation 1 puts white on the right face, 2 on the front, 0 on top.
  'corner-white-right': {
    before: cornerSwap(URF, DFR, 1),
    goal: firstLayerDone,
    describe: 'corner above its slot with white facing right -> first layer done',
  },
  'corner-white-front': {
    before: cornerSwap(URF, DFR, 2),
    goal: firstLayerDone,
    describe: 'corner above its slot with white facing front -> first layer done',
  },
  'corner-white-up': {
    before: cornerSwap(URF, DFR, 0),
    goal: firstLayerDone,
    describe: 'corner above its slot with white facing up -> first layer done',
  },
  'corner-eject': {
    // Sitting in the bottom-front-right slot but twisted — the commonest form of
    // "in the bottom layer but wrong". The guide's algorithm works on the face of
    // the slot the corner currently occupies, which is the front-right here.
    before: mutate({ co: [0, 0, 0, 0, 1, 0, 0, 0] }),
    goal: (after) =>
      [URF, UFL, ULB, UBR].includes(after.cp.indexOf(DFR)) &&
      crossDone(after) &&
      // The other three bottom corners were solved and must stay solved.
      [DLF, DBL, DRB].every((i) => after.cp[i] === i && after.co[i] === 0),
    describe: 'twisted corner in its own bottom slot -> lifted to the top, rest preserved',
  },

  // --- the middle layer -----------------------------------------------------
  // Orientation 1 at the top-front puts the edge's front colour on the front
  // face, which is the cue the guide tells the reader to look for.
  'middle-right': {
    before: edgeSwap(UF, FR, true),
    goal: (after) => firstLayerDone(after) && after.ep[FR] === FR && after.eo[FR] === 0,
    describe: 'edge at top-front, front colour matching -> front-right slot filled',
  },
  'middle-left': {
    before: edgeSwap(UF, FL, true),
    goal: (after) => firstLayerDone(after) && after.ep[FL] === FL && after.eo[FL] === 0,
    describe: 'edge at top-front, front colour matching -> front-left slot filled',
  },
  'middle-evict': {
    // A wrong edge sits in the front-right slot and nothing useful is on top.
    before: edgeSwap(FR, FL, false),
    goal: (after, before) =>
      // The edge that was stuck must now be in the top layer, where it can be
      // aimed properly — and the first layer must be untouched.
      firstLayerDone(after) && [UR, UF, UL, UB].includes(after.ep.indexOf(before.ep[FR])),
    describe: 'wrong edge in the front-right slot -> evicted to the top layer',
  },

  // --- the yellow cross -----------------------------------------------------
  // eo = 1 means that top edge does NOT show yellow on top.
  'oll-line': {
    // Left and right top edges up: a line running left to right.
    before: mutate({ eo: [0, 1, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0] }),
    goal: (after) => topEdgesUp(after) === 4,
    describe: 'line running left-to-right -> full yellow cross',
  },
  'oll-L': {
    // Back and left top edges up: the L the guide tells you to position.
    before: mutate({ eo: [1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] }),
    goal: (after) =>
      // One application turns the L into a left-to-right line; a second finishes.
      topEdgesUp(after) === 2 && after.eo[UR] === 0 && after.eo[UL] === 0,
    describe: 'L at back and left -> line running left-to-right',
  },
  'oll-dot': {
    before: mutate({ eo: [1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0] }),
    goal: (after) => topEdgesUp(after) === 2,
    describe: 'dot -> two edges up',
  },

  // --- the whole yellow face ------------------------------------------------
  // Orientation 2 means the yellow sticker sits on the corner's anticlockwise
  // side; 1 means clockwise. With exactly one corner up the other three must
  // share a value — the mod-3 law makes a mix impossible.
  'top-face-sune': {
    // Finished corner at the front-left, others anticlockwise.
    before: mutate({ co: [2, 0, 2, 2, 0, 0, 0, 0] }),
    goal: (after) => topCornersUp(after) === 4,
    describe: 'one corner up at front-left, others anticlockwise -> whole yellow face',
  },
  'top-face-antisune': {
    // Finished corner at the back-right, others clockwise.
    before: mutate({ co: [1, 1, 1, 0, 0, 0, 0, 0] }),
    goal: (after) => topCornersUp(after) === 4,
    describe: 'one corner up at back-right, others clockwise -> whole yellow face',
  },
  'top-face-reduce': {
    // Two corners up: not a finishing case, so Sune must make progress toward
    // one rather than finish outright.
    before: mutate({ co: [0, 0, 1, 2, 0, 0, 0, 0] }),
    goal: (after) => [1, 2].includes(topCornersUp(after)),
    describe: 'two corners up -> a case with one or two up, closer to finishing',
  },
}

describe('walkthrough cases solve the positions they claim to', () => {
  const cases: { chapter: string; heading: string; entry: AlgorithmCase }[] = []
  for (const chapter of WALKTHROUGH_CHAPTERS) {
    for (const section of chapter.sections) {
      for (const entry of section.cases ?? []) {
        cases.push({ chapter: chapter.id, heading: section.heading ?? '', entry })
      }
    }
  }

  it('has cases to check', () => {
    expect(cases.length).toBeGreaterThan(12)
  })

  const withScenarios = cases.filter((c) => c.entry.verify)

  it.each(
    withScenarios.map((c) => [c.entry.verify!, c.entry.algorithm, c] as const),
  )('[%s] %s', (key, algorithm, entry) => {
    const scenario = SCENARIOS[key]
    expect(scenario, `no scenario named "${key}"`).toBeDefined()

    const after = applyAlgorithm(scenario.before, algorithm)
    expect(
      scenario.goal(after, scenario.before),
      `"${algorithm}" failed: ${scenario.describe} (chapter ${entry.chapter})`,
    ).toBe(true)
  })

  /**
   * The two-application claims the guide makes explicitly, checked end to end
   * rather than one step at a time.
   */
  it('the L case really reaches the cross in two applications', () => {
    const alg = "F R U R' U' F'"
    let state = SCENARIOS['oll-L'].before
    state = applyAlgorithm(state, alg)
    state = applyAlgorithm(state, alg)
    expect(topEdgesUp(state)).toBe(4)
  })

  it('the dot really reaches the cross in three applications', () => {
    const alg = "F R U R' U' F'"
    // Dot -> L, then reposition so the two up edges sit at back and left, then
    // two more applications. This is exactly the route the chapter describes.
    let state = applyAlgorithm(SCENARIOS['oll-dot'].before, alg)
    expect(topEdgesUp(state)).toBe(2)
    // Reposition: bring the pair round to back+left.
    for (const setup of ['', 'U', 'U2', "U'"]) {
      const positioned = setup === '' ? state : applyAlgorithm(state, setup)
      if (positioned.eo[UL] === 0 && positioned.eo[UB] === 0) {
        state = positioned
        break
      }
    }
    state = applyAlgorithm(state, alg)
    state = applyAlgorithm(state, alg)
    expect(topEdgesUp(state)).toBe(4)
  })

  /**
   * The guide promises the yellow face never costs more than two algorithms.
   * Checked across every reachable corner-orientation case, not just the ones
   * shown as examples.
   */
  it('the yellow face never needs more than two algorithms', () => {
    const SUNE = "R U R' U R U2 R'"
    const ANTI = "R U2 R' U' R U' R'"
    const setups = ['', 'U', 'U2', "U'"]

    let worst = 0
    let checked = 0
    for (let a = 0; a < 3; a++) {
      for (let b = 0; b < 3; b++) {
        for (let c = 0; c < 3; c++) {
          for (let d = 0; d < 3; d++) {
            if ((a + b + c + d) % 3 !== 0) continue
            checked++
            const start = mutate({ co: [a, b, c, d, 0, 0, 0, 0] })
            if (topCornersUp(start) === 4) continue

            // Breadth-first over (setup, algorithm), to a depth of two.
            let solvedAt = 0
            outer: for (let depth = 1; depth <= 2; depth++) {
              const frontier: CubeState[] = [start]
              let next: CubeState[] = frontier
              for (let step = 0; step < depth; step++) {
                const expanded: CubeState[] = []
                for (const state of next) {
                  for (const setup of setups) {
                    const positioned = setup === '' ? state : applyAlgorithm(state, setup)
                    for (const alg of [SUNE, ANTI]) {
                      expanded.push(applyAlgorithm(positioned, alg))
                    }
                  }
                }
                next = expanded
              }
              if (next.some((s) => topCornersUp(s) === 4)) {
                solvedAt = depth
                break outer
              }
            }
            expect(
              solvedAt,
              `corner twists [${a}${b}${c}${d}] needed more than two algorithms`,
            ).toBeGreaterThan(0)
            worst = Math.max(worst, solvedAt)
          }
        }
      }
    }
    expect(checked).toBe(27)
    expect(worst).toBeLessThanOrEqual(2)
  }, 30_000)

  /**
   * The conjugated variants the guide gives for aiming the last two algorithms
   * must still be pure 3-cycles — that is the entire claim being made about
   * conjugation, and if it failed the reader would wreck their finished corners.
   */
  it('the conjugated 3-cycles leave everything else alone', () => {
    const pairs: [string, string][] = [
      ["R' F R' B2 R F' R' B2 R2", 'corner 3-cycle'],
      ["U R' F R' B2 R F' R' B2 R2 U'", 'corner 3-cycle, aimed'],
      ["R U' R U R U R U' R' U' R2", 'edge 3-cycle'],
      ["U R U' R U R U R U' R' U' R2 U'", 'edge 3-cycle, aimed'],
    ]
    for (const [algorithm, label] of pairs) {
      const after = applyAlgorithm(SOLVED, algorithm)
      // Nothing below the last layer may move.
      expect(firstLayerDone(after), `${label} disturbed the first layer`).toBe(true)
      expect(middleDone(after), `${label} disturbed the middle layer`).toBe(true)
      expect(isSolved(after)).toBe(false)
    }
  })

  it('every case algorithm parses cleanly', () => {
    for (const { entry } of cases) {
      expect(() => parseMoves(entry.algorithm), entry.algorithm).not.toThrow()
    }
  })

  it('every scenario defined here is actually used by a case', () => {
    const used = new Set(withScenarios.map((c) => c.entry.verify))
    const unused = Object.keys(SCENARIOS).filter((key) => !used.has(key))
    expect(unused, `scenarios defined but never referenced: ${unused.join(', ')}`).toEqual([])
  })
})

describe('walkthrough structure', () => {
  it('gives every case a situation, an algorithm and a reason', () => {
    for (const chapter of WALKTHROUGH_CHAPTERS) {
      for (const section of chapter.sections) {
        for (const entry of section.cases ?? []) {
          expect(entry.when.length, `${chapter.id}: empty "when"`).toBeGreaterThan(10)
          expect(entry.algorithm.length, `${chapter.id}: empty algorithm`).toBeGreaterThan(1)
          expect(entry.then.length, `${chapter.id}: empty "then"`).toBeGreaterThan(20)
        }
      }
    }
  })

  it('tells the reader how to hold the cube', () => {
    for (const chapter of WALKTHROUGH_CHAPTERS) {
      expect(chapter.holdNote, `${chapter.id} has no hold note`).toBeTruthy()
    }
  })
})
