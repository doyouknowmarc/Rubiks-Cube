import { describe, expect, it } from 'vitest'

import {
  SOLVED,
  applyAlgorithm,
  applyMoves,
  formatMoves,
  isSolved,
  randomScramble,
  stateFromString,
  toFaceletString,
  type CubeState,
} from '../src/cube'
import {
  STAGES,
  solveBeginner,
  solutionMoves,
  solutionAlgorithm,
  stepsByStage,
  type Stage,
} from '../src/cube/solvers/beginner'

function seededRandom(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0
    return state / 0x100000000
  }
}

const D_EDGES = [4, 5, 6, 7]
const D_CORNERS = [4, 5, 6, 7]
const MIDDLE_EDGES = [8, 9, 10, 11]

const crossDone = (s: CubeState) => D_EDGES.every((i) => s.ep[i] === i && s.eo[i] === 0)
const firstLayerDone = (s: CubeState) => D_CORNERS.every((i) => s.cp[i] === i && s.co[i] === 0)
const middleDone = (s: CubeState) => MIDDLE_EDGES.every((i) => s.ep[i] === i && s.eo[i] === 0)

describe('the beginner solver', () => {
  it('returns no steps for an already-solved cube', () => {
    expect(solveBeginner(SOLVED)).toEqual([])
  })

  it('solves a single scrambling move', () => {
    const state = applyAlgorithm(SOLVED, 'R')
    const steps = solveBeginner(state)
    expect(isSolved(applyMoves(state, solutionMoves(steps)))).toBe(true)
  })

  /**
   * The headline guarantee. Ten thousand random scrambles, every one solved,
   * every solution verified by replaying it against the engine rather than
   * trusting the solver's own claim that it finished.
   */
  it('solves 10,000 random scrambles', () => {
    const random = seededRandom(0xc0ffee)
    const lengths: number[] = []

    for (let trial = 0; trial < 10_000; trial++) {
      const scramble = randomScramble(25, random)
      const state = applyMoves(SOLVED, scramble)

      let steps
      try {
        steps = solveBeginner(state)
      } catch (error) {
        throw new Error(
          `Solver threw on scramble "${formatMoves(scramble)}": ${(error as Error).message}`,
        )
      }

      const moves = solutionMoves(steps)
      expect(
        isSolved(applyMoves(state, moves)),
        `Solution did not solve scramble "${formatMoves(scramble)}"`,
      ).toBe(true)
      lengths.push(moves.length)
    }

    lengths.sort((a, b) => a - b)
    const median = lengths[Math.floor(lengths.length / 2)]
    // A beginner layer-by-layer solve normally runs 100-130 moves. Well under
    // that would mean a stage is being skipped; well over means a stage has
    // regressed into brute force.
    expect(median).toBeGreaterThan(80)
    expect(median).toBeLessThan(140)
    expect(lengths[lengths.length - 1]).toBeLessThan(220)
  }, 120_000)

  it('builds the cube up in the right order, stage by stage', () => {
    const random = seededRandom(4711)
    for (let trial = 0; trial < 200; trial++) {
      const state = applyMoves(SOLVED, randomScramble(25, random))
      const steps = solveBeginner(state)

      // Replay the solution and check that each stage's goal is met by the time
      // that stage ends, and never undone afterwards. This is what makes the
      // solution *teachable* rather than merely correct.
      const seen = new Set<Stage>()
      for (let i = 0; i < steps.length; i++) {
        const step = steps[i]
        seen.add(step.stage)
        const isLastOfStage = i === steps.length - 1 || steps[i + 1].stage !== step.stage
        if (!isLastOfStage) continue

        const after = step.stateAfter
        switch (step.stage) {
          case 'cross':
            expect(crossDone(after)).toBe(true)
            break
          case 'first-layer-corners':
            expect(crossDone(after) && firstLayerDone(after)).toBe(true)
            break
          case 'middle-layer':
            expect(crossDone(after) && firstLayerDone(after) && middleDone(after)).toBe(true)
            break
          case 'oll-edges':
            expect([0, 1, 2, 3].every((i) => after.eo[i] === 0)).toBe(true)
            break
          case 'oll-corners':
            expect([0, 1, 2, 3].every((i) => after.co[i] === 0)).toBe(true)
            break
          case 'pll-corners':
            expect([0, 1, 2, 3].every((i) => after.cp[i] === i)).toBe(true)
            break
          case 'pll-edges':
            expect(isSolved(after)).toBe(true)
            break
        }
      }
      expect(seen.size).toBeGreaterThan(0)
    }
  }, 30_000)

  it('never breaks a layer it has already finished', () => {
    const random = seededRandom(8888)
    for (let trial = 0; trial < 200; trial++) {
      const state = applyMoves(SOLVED, randomScramble(25, random))
      const steps = solveBeginner(state)

      let crossEstablished = false
      let firstLayerEstablished = false
      let middleEstablished = false

      for (const step of steps) {
        const after = step.stateAfter
        if (crossEstablished) {
          expect(crossDone(after), `cross broken during ${step.stage}`).toBe(true)
        }
        if (firstLayerEstablished) {
          expect(firstLayerDone(after), `first layer broken during ${step.stage}`).toBe(true)
        }
        if (middleEstablished) {
          expect(middleDone(after), `middle layer broken during ${step.stage}`).toBe(true)
        }
        // A stage counts as established only once the solver has moved past it.
        if (step.stage !== 'cross' && crossDone(after)) crossEstablished = true
        if (
          step.stage !== 'cross' &&
          step.stage !== 'first-layer-corners' &&
          firstLayerDone(after)
        ) {
          firstLayerEstablished = true
        }
        if (
          step.stage !== 'cross' &&
          step.stage !== 'first-layer-corners' &&
          step.stage !== 'middle-layer' &&
          middleDone(after)
        ) {
          middleEstablished = true
        }
      }
    }
  }, 30_000)

  it('records each step accurately', () => {
    const state = applyAlgorithm(SOLVED, "R U R' U' F2 L D B R2 U'")
    const steps = solveBeginner(state)

    for (const step of steps) {
      // The recorded before/after must match what the moves actually do.
      expect(applyMoves(step.stateBefore, step.moves)).toEqual(step.stateAfter)
      expect(step.moves.length).toBeGreaterThan(0)
      expect(step.explanation.length).toBeGreaterThan(0)
      expect(STAGES.some((s) => s.id === step.stage)).toBe(true)
      // piecesAffected is computed from the diff, so it must be non-empty for a
      // step that does anything at all.
      expect(step.piecesAffected.length).toBeGreaterThan(0)
    }

    // Steps must chain: each one starts where the last finished.
    for (let i = 1; i < steps.length; i++) {
      expect(steps[i].stateBefore).toEqual(steps[i - 1].stateAfter)
    }
    expect(steps[0].stateBefore).toEqual(state)
  })

  it('groups steps into stages in order', () => {
    const state = applyAlgorithm(SOLVED, "B2 D' R U2 F L' U R2 F'")
    const groups = stepsByStage(solveBeginner(state))
    const order = groups.map((g) => g.info.id)
    const expected = STAGES.map((s) => s.id).filter((id) => order.includes(id))
    expect(order).toEqual(expected)
  })

  it('produces a solution string that solves the cube', () => {
    const state = stateFromString(toFaceletString(applyAlgorithm(SOLVED, "F R U' L2 D B2 R'")))
    const algorithm = solutionAlgorithm(solveBeginner(state))
    expect(isSolved(applyAlgorithm(state, algorithm))).toBe(true)
  })
})

/**
 * The insertion tables are the one place in the solver where a symmetry mistake
 * could hide: three of four slots would work and the fourth would fail only on
 * rare scrambles. Rather than hope the fuzz test catches it, rebuild the exact
 * position each table entry claims to handle and check it directly.
 */
describe('the insertion tables', () => {
  const CROSS_SLOT_FACE: Record<number, string> = { 4: 'R', 5: 'F', 6: 'L', 7: 'B' }
  const CROSS_FLIPPED_HELPER: Record<number, string> = { 4: 'F', 5: 'L', 6: 'B', 7: 'R' }

  /** Cross edge sitting at the top position directly above its home slot. */
  function edgeWaitingAbove(slot: number, flipped: boolean): CubeState {
    const above = slot - 4
    const ep = [...SOLVED.ep]
    const eo = [...SOLVED.eo]
    ep[above] = slot
    ep[slot] = above
    eo[above] = flipped ? 1 : 0
    eo[slot] = 0
    return { cp: [...SOLVED.cp], co: [...SOLVED.co], ep, eo }
  }

  it.each([4, 5, 6, 7])('inserts an upright cross edge into slot %i', (slot) => {
    const result = applyAlgorithm(edgeWaitingAbove(slot, false), `${CROSS_SLOT_FACE[slot]}2`)
    expect(crossDone(result)).toBe(true)
  })

  it.each([4, 5, 6, 7])('inserts a flipped cross edge into slot %i', (slot) => {
    const algorithm = `U ${CROSS_FLIPPED_HELPER[slot]} ${CROSS_SLOT_FACE[slot]}' ${CROSS_FLIPPED_HELPER[slot]}'`
    const result = applyAlgorithm(edgeWaitingAbove(slot, true), algorithm)
    expect(crossDone(result)).toBe(true)
  })

  const CORNER_LIFT: Record<number, string> = { 4: 'R', 5: 'F', 6: 'L', 7: 'B' }
  const CORNER_NEIGHBOUR: Record<number, string> = { 4: 'F', 5: 'L', 6: 'B', 7: 'R' }

  /** First-layer corner sitting at the top corner directly above its home. */
  function cornerWaitingAbove(slot: number, orientation: number): CubeState {
    const above = slot - 4
    const cp = [...SOLVED.cp]
    const co = [...SOLVED.co]
    cp[above] = slot
    cp[slot] = above
    co[above] = orientation
    co[slot] = 0
    return { cp, co, ep: [...SOLVED.ep], eo: [...SOLVED.eo] }
  }

  it.each([
    [4, 0],
    [4, 1],
    [4, 2],
    [5, 0],
    [5, 1],
    [5, 2],
    [6, 0],
    [6, 1],
    [6, 2],
    [7, 0],
    [7, 1],
    [7, 2],
  ])('inserts corner into slot %i at orientation %i', (slot, orientation) => {
    const lift = CORNER_LIFT[slot]
    const neighbour = CORNER_NEIGHBOUR[slot]
    const algorithm =
      orientation === 1
        ? `${lift} U ${lift}'`
        : orientation === 2
          ? `${neighbour}' U' ${neighbour}`
          : `${lift} ${neighbour} ${lift}2 ${neighbour}' ${lift}'`

    const result = applyAlgorithm(cornerWaitingAbove(slot, orientation), algorithm)
    expect(crossDone(result)).toBe(true)
    expect(firstLayerDone(result)).toBe(true)
  })
})
