import { describe, expect, it } from 'vitest'

import {
  effectOf,
  formatMoves,
  isPureThreeCycle,
  order,
  parseMoves,
  sequenceToState,
  simplify,
  isSolved,
} from '../src/cube'
import { CHAPTERS, allDemos } from '../src/learn/chapters'

/**
 * The teaching site's claims, checked against the engine.
 *
 * This is the mechanism that keeps the site honest. Every demo declares what the
 * engine must report about its algorithm, and this suite verifies it on every
 * build. If a claim is wrong, the build fails — the documentation cannot drift
 * away from the truth, because the truth is computed rather than remembered.
 *
 * This is not a hypothetical safeguard. Writing chapter 4 turned up the fact
 * that `Niklas` twists all three corners it cycles, contradicting several
 * published descriptions of it as a pure 3-cycle. The chapter now says so, and
 * this suite is why.
 */
describe('the teaching site tells the truth', () => {
  const demos = allDemos()

  it('has demos to check', () => {
    expect(demos.length).toBeGreaterThan(10)
  })

  it.each(demos.map((entry) => [entry.chapter.id, entry.demo.algorithm, entry.demo] as const))(
    '[%s] %s',
    (_chapterId, _algorithm, demo) => {
      const moves = parseMoves(demo.algorithm)
      const expectations = demo.expect
      if (!expectations) return

      const effect = effectOf(moves)

      if (expectations.pieces !== undefined) {
        expect(
          effect.pieceCount,
          `"${demo.algorithm}" actually disturbs ${effect.pieceCount} pieces (${effect.summary})`,
        ).toBe(expectations.pieces)
      }

      if (expectations.order !== undefined) {
        // An identity sequence has order 1 and `order()` handles that; anything
        // else must come home in exactly the stated number of repetitions.
        expect(
          order(sequenceToState(moves)),
          `"${demo.algorithm}" has a different order than claimed`,
        ).toBe(expectations.order)
      }

      if (expectations.pureThreeCycle !== undefined) {
        expect(
          isPureThreeCycle(moves),
          `"${demo.algorithm}" pure-3-cycle claim is wrong (${effect.summary})`,
        ).toBe(expectations.pureThreeCycle)
      }

      if (expectations.lastLayerSafe) {
        // "Last-layer safe" means it leaves the bottom layer and the middle
        // slice completely untouched — the property that makes an algorithm
        // usable at the end of a solve.
        const BOTTOM_CORNERS = new Set([4, 5, 6, 7])
        const BOTTOM_EDGES = new Set([4, 5, 6, 7])
        const MIDDLE_EDGES = new Set([8, 9, 10, 11])

        const trespassing = effect.changed.filter((change) => {
          if (change.ref.kind === 'corner') {
            return BOTTOM_CORNERS.has(change.from) || BOTTOM_CORNERS.has(change.to)
          }
          return (
            BOTTOM_EDGES.has(change.from) ||
            BOTTOM_EDGES.has(change.to) ||
            MIDDLE_EDGES.has(change.from) ||
            MIDDLE_EDGES.has(change.to)
          )
        })
        expect(
          trespassing,
          `"${demo.algorithm}" disturbs pieces below the last layer`,
        ).toEqual([])
      }
    },
  )

  it('every demo algorithm parses and round-trips', () => {
    for (const { demo } of demos) {
      const moves = parseMoves(demo.algorithm)
      expect(formatMoves(moves)).toBe(demo.algorithm)
    }
  })

  /**
   * Chapter 4 states the commutator law as exact numbers. Those exact numbers
   * are established by exhaustive search in `analysis.test.ts`; this checks the
   * three specific examples the chapter shows a reader.
   */
  it('chapter 4 commutator examples behave as the chapter says', () => {
    // Zero overlap: the identity.
    expect(isSolved(sequenceToState(parseMoves("R L R' L'")))).toBe(true)

    // One-piece overlap: exactly three pieces, cleanly.
    const threeCycle = parseMoves("U R2 U' L2 U R2 U' L2")
    expect(effectOf(threeCycle).pieceCount).toBe(3)
    expect(isPureThreeCycle(threeCycle)).toBe(true)

    // Heavy overlap: a sprawl.
    expect(effectOf(parseMoves("R' F R U R' F' R U'")).pieceCount).toBeGreaterThan(6)
  })

  it('chapter 5 shows the same tool aimed at different pieces', () => {
    const tool = parseMoves("U R2 U' L2 U R2 U' L2")
    const aimed = parseMoves("F U R2 U' L2 U R2 U' L2 F'")

    const direct = effectOf(tool)
    const conjugated = effectOf(aimed)

    // Same shape...
    expect(direct.pieceCount).toBe(3)
    expect(conjugated.pieceCount).toBe(3)
    // ...different target, which is the entire point of a conjugate.
    expect(conjugated.cycles[0].names).not.toEqual(direct.cycles[0].names)
  })

  it('chapter 6 is right that a two-piece change is unreachable', () => {
    // Asserted exhaustively in analysis.test.ts; spot-checked here so the claim
    // is tied to the chapter that makes it.
    for (const algorithm of ["R U R' U'", 'R U', "F R' F' R", "R' F R' B2 R F' R' B2 R2"]) {
      expect(effectOf(parseMoves(algorithm)).pieceCount).not.toBe(2)
    }
  })

  it('chapter 6 T-perm really is two swaps', () => {
    const effect = effectOf(parseMoves("R U R' U' R' F R2 U' R' U' R U R' F'"))
    expect(effect.pieceCount).toBe(4)
    expect(effect.cycles).toHaveLength(2)
    expect(effect.cycles.every((cycle) => cycle.positions.length === 2)).toBe(true)
  })

  it('chapter 3 orders are exactly as printed', () => {
    expect(order(sequenceToState(parseMoves("R U R' U'")))).toBe(6)
    expect(order(sequenceToState(parseMoves('R U')))).toBe(105)
    // The chapter claims no sequence exceeds 1260; `order()` throws past that,
    // so a sequence with a large order is a useful boundary check.
    expect(order(sequenceToState(parseMoves("R U2 D' B D'")))).toBe(1260)
  })
})

describe('chapter structure', () => {
  it('numbers chapters consecutively from one', () => {
    expect(CHAPTERS.map((chapter) => chapter.number)).toEqual(
      CHAPTERS.map((_, index) => index + 1),
    )
  })

  it('gives every chapter a unique id, a title and a summary', () => {
    const ids = new Set<string>()
    for (const chapter of CHAPTERS) {
      expect(chapter.id).toMatch(/^[a-z-]+$/)
      expect(ids.has(chapter.id)).toBe(false)
      ids.add(chapter.id)
      expect(chapter.title.length).toBeGreaterThan(8)
      expect(chapter.summary.length).toBeGreaterThan(20)
      expect(chapter.sections.length).toBeGreaterThan(0)
    }
  })

  it('gives every section some body text', () => {
    for (const chapter of CHAPTERS) {
      for (const section of chapter.sections) {
        expect(section.body.length, `${chapter.id} has an empty section`).toBeGreaterThan(0)
        for (const paragraph of section.body) {
          expect(paragraph.trim().length).toBeGreaterThan(0)
        }
      }
    }
  })

  /**
   * A standalone demo needs a caption to say what the reader is looking at.
   * Demos nested inside a walkthrough case deliberately have none — the
   * explanation sits immediately above the cube, so a caption would just repeat
   * it — and `allDemos()` only walks the chapter-level ones.
   */
  it('gives every standalone demo a caption', () => {
    for (const { chapter, demo } of allDemos()) {
      expect(demo.caption, `${chapter.id}: "${demo.algorithm}" has no caption`).toBeDefined()
      expect(demo.caption!.trim().length).toBeGreaterThan(10)
    }
  })

  /**
   * A demo whose algorithm simplifies to nothing would animate as a no-op and
   * silently teach nothing — except in chapter 4, where the identity IS the
   * lesson.
   */
  it('only uses a do-nothing algorithm where that is the point', () => {
    for (const { chapter, demo } of allDemos()) {
      const isIdentity = simplify(parseMoves(demo.algorithm)).length === 0
      const claimsIdentity = demo.expect?.pieces === 0
      if (isIdentity) {
        expect(claimsIdentity, `${chapter.id}: "${demo.algorithm}" does nothing unexpectedly`).toBe(
          true,
        )
      }
    }
  })
})
