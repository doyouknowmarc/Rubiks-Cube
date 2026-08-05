/**
 * Shared shapes for the teaching curriculum.
 *
 * These live apart from the chapter content so that the theory chapters
 * (`chapters.ts`) and the practical walkthroughs (`walkthrough.ts`) can both
 * depend on them without importing each other — a cycle that would otherwise
 * blow up at module-evaluation time, since both build their chapter arrays at
 * the top level.
 */

/**
 * What the engine must report about an algorithm, checked in
 * `tests/learn.test.ts`. Omitted fields are not asserted.
 */
export interface Expectations {
  /** Exact number of pieces disturbed. */
  readonly pieces?: number
  /** How many times it must repeat before the cube returns to start. */
  readonly order?: number
  /** Must be a pure 3-cycle: three pieces permuted, correctly oriented. */
  readonly pureThreeCycle?: boolean
  /** Must leave the bottom two layers completely untouched. */
  readonly lastLayerSafe?: boolean
}

export interface Demo {
  /** Algorithm in standard notation. */
  readonly algorithm: string
  /**
   * Omitted when the demo sits directly beneath an explanation that would only
   * be repeated — as it does inside a walkthrough case.
   */
  readonly caption?: string
  readonly expect?: Expectations
}

/**
 * One entry in a "what you see → what to do" table.
 *
 * The walkthrough chapters are built from these rather than prose, so that the
 * step-by-step instructions and the machine-verified claims are the same data.
 * A case whose algorithm does not do what `verify` says fails the build.
 */
export interface AlgorithmCase {
  /** The situation on the cube, as the reader would recognise it. */
  readonly when: string
  /** How to orient or line up the cube before starting, if it matters. */
  readonly hold?: string
  readonly algorithm: string
  /** What it achieves, and why it is built that way. */
  readonly then: string
  readonly expect?: Expectations
  /**
   * A named scenario in `tests/walkthrough.test.ts` that rebuilds the exact
   * position this case claims to handle and checks the algorithm solves it.
   *
   * This is stronger than `expect`, which only describes an algorithm in the
   * abstract. A cross insertion is not "a sequence that disturbs six pieces" —
   * it is "the sequence that takes *this* edge from *there* to *there*", and
   * only rebuilding the position can check that.
   */
  readonly verify?: string
}

export interface Section {
  readonly heading?: string
  readonly body: readonly string[]
  readonly demos?: readonly Demo[]
  /** A pulled-out point worth pausing on. */
  readonly aside?: string
  /** A "what you see → what to do" table. */
  readonly cases?: readonly AlgorithmCase[]
}

export interface Chapter {
  readonly id: string
  readonly number: number
  readonly title: string
  readonly summary: string
  readonly sections: readonly Section[]
  /**
   * Shown prominently at the top of the walkthrough chapters.
   *
   * Every algorithm on this site names specific faces (`R`, `U`, `F'`), which is
   * only meaningful once the cube is held a fixed way. Tutorials that say "hold
   * the cube so the slot is at front-right" quietly require the reader to
   * re-derive every algorithm for four orientations; pinning the grip once
   * instead means the notation can be followed literally.
   */
  readonly holdNote?: string
}

/** The one instruction the walkthrough chapters depend on. */
export const HOLD_INSTRUCTION =
  'Hold the cube with the **white centre facing down** and the **green centre facing you**, and keep it that way. ' +
  'Then the letters below always mean the same faces: **U** the yellow top, **D** the white bottom, ' +
  '**F** green (toward you), **B** blue (away), **R** orange (right), **L** red (left). ' +
  'A letter on its own means a quarter turn clockwise *looking at that face from outside*; ' +
  "`'` means anticlockwise; `2` means a half turn."
