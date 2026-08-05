import { beforeAll, describe, expect, it } from 'vitest'

import {
  SOLVED,
  applyAlgorithm,
  applyMoves,
  formatMoves,
  isSolved,
  randomScramble,
} from '../src/cube'
import { initKociemba, solveKociemba, isKociembaReady, KociembaError } from '../src/cube/solvers/kociemba'
import { solveBeginner, solutionMoves } from '../src/cube/solvers/beginner'

function seededRandom(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0
    return state / 0x100000000
  }
}

describe('the two-phase solver', () => {
  beforeAll(async () => {
    await initKociemba()
  }, 60_000)

  it('reports itself ready once the tables are built', () => {
    expect(isKociembaReady()).toBe(true)
  })

  it('returns nothing for a solved cube', async () => {
    expect(await solveKociemba(SOLVED)).toEqual([])
  })

  it('solves 200 random scrambles in about twenty moves', async () => {
    const random = seededRandom(31415)
    const lengths: number[] = []

    for (let trial = 0; trial < 200; trial++) {
      const scramble = randomScramble(25, random)
      const state = applyMoves(SOLVED, scramble)
      const solution = await solveKociemba(state)

      expect(
        isSolved(applyMoves(state, solution)),
        `Solution did not solve "${formatMoves(scramble)}"`,
      ).toBe(true)
      lengths.push(solution.length)
    }

    const longest = Math.max(...lengths)
    // Kociemba's two-phase method reliably lands in the low twenties. It does
    // not guarantee the true optimum (that is a much harder search), but
    // anything above 30 would mean something has gone wrong.
    expect(longest).toBeLessThanOrEqual(30)
  }, 120_000)

  /**
   * The point of shipping both solvers, made concrete: the machine's answer is
   * far shorter, and that is exactly why it is useless for learning.
   */
  it('is dramatically shorter than the beginner method', async () => {
    const random = seededRandom(2024)
    let machineTotal = 0
    let humanTotal = 0

    for (let trial = 0; trial < 25; trial++) {
      const state = applyMoves(SOLVED, randomScramble(25, random))
      machineTotal += (await solveKociemba(state)).length
      humanTotal += solutionMoves(solveBeginner(state)).length
    }

    expect(machineTotal).toBeLessThan(humanTotal / 3)
  }, 60_000)

  it('refuses to solve an impossible cube', async () => {
    // A single twisted corner: no sequence of turns can produce it.
    const impossible = { ...SOLVED, co: [1, 0, 0, 0, 0, 0, 0, 0] }
    await expect(solveKociemba(impossible)).rejects.toThrow(KociembaError)
  })

  it('agrees with the engine on what a solution does', async () => {
    const state = applyAlgorithm(SOLVED, "R U R' U' F2 L D B R2 U'")
    const solution = await solveKociemba(state)
    // Applying the solution and then undoing the scramble must be equivalent —
    // both reach solved, which is only possible if the solver and the engine
    // agree on the meaning of every move.
    expect(isSolved(applyMoves(state, solution))).toBe(true)
  })
})
