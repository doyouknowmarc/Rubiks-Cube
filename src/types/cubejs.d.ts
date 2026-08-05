/**
 * Type declarations for `cubejs`, which ships none.
 *
 * Only the surface we actually use is declared. Deliberately narrow: a wider
 * guess at the library's API would be untested fiction, and the parts we do
 * touch are exercised by `tests/kociemba.test.ts`.
 */
declare module 'cubejs' {
  export default class Cube {
    constructor()

    /** Parse a 54-character facelet string in URFDLB order. */
    static fromString(facelets: string): Cube

    /**
     * Build the two-phase pruning tables. Takes roughly a second and must be
     * called before the first `solve()`.
     */
    static initSolver(): void

    /** A random-state scramble, as an algorithm string. */
    static scramble(): string

    /** Near-optimal solution as an algorithm string. */
    solve(maxDepth?: number): string

    /** Apply an algorithm string in place. */
    move(algorithm: string): void

    /** Render as a 54-character facelet string in URFDLB order. */
    asString(): string
  }
}
