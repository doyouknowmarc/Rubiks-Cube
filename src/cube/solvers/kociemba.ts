/**
 * The two-phase solver — the machine's answer, as opposed to the human's.
 *
 * Where the beginner solver builds the cube up layer by layer in around 120
 * moves, this finds a solution in roughly 20. The two look nothing alike, and
 * the reason is worth understanding, because it is the clearest illustration of
 * what "solving" means to a search algorithm versus to a person.
 *
 * Kociemba's method works in two phases, defined by a subgroup:
 *
 *     G1 = <U, D, L2, R2, F2, B2>
 *
 * G1 is the set of positions reachable using only top and bottom quarter turns
 * plus half turns of the four sides. Positions in G1 have a special property:
 * every corner is untwisted, every edge is unflipped, and the four middle-slice
 * edges are somewhere in the middle slice. Orientation is entirely solved;
 * only position remains.
 *
 * Phase 1 searches for any sequence that lands the scramble inside G1 — it does
 * not care where the pieces are, only that they are all the right way round.
 * Phase 2 then finishes the job using only G1 moves, which can no longer break
 * the orientation that phase 1 established.
 *
 * Splitting the problem this way shrinks an intractable search into two easy
 * ones. But it also explains why the output is unreadable to a human: the
 * solver is not building layers, it is navigating toward an algebraic property.
 * Watch a phase-1 solution and the cube appears to get *worse*, right up until
 * it suddenly becomes solvable in a dozen moves.
 *
 * The heavy lifting is delegated to `cubejs`, a well-tested implementation. It
 * needs to build pruning tables before its first solve — about a second of work
 * — which is why the browser path runs it in a worker.
 */

import { type CubeState, type Move } from '../types'
import { toFaceletString } from '../facelets'
import { parseMoves, applyMoves } from '../moves'
import { validate } from '../validate'
import { isSolved } from '../cubie'

/**
 * The cubejs module surface we rely on. Declared locally because the package
 * ships no types.
 */
interface CubeJsStatic {
  new (): CubeJsInstance
  fromString(facelets: string): CubeJsInstance
  initSolver(): void
}

interface CubeJsInstance {
  solve(maxDepth?: number): string
  move(algorithm: string): void
  asString(): string
}

let cubeJs: CubeJsStatic | null = null
let solverReady = false

/**
 * Load the library. Kept separate from table initialisation so that callers can
 * pay the two costs at different times.
 */
async function loadCubeJs(): Promise<CubeJsStatic> {
  if (!cubeJs) {
    const imported = (await import('cubejs')) as unknown as
      | CubeJsStatic
      | { default: CubeJsStatic }
    cubeJs = 'default' in imported ? imported.default : imported
  }
  return cubeJs
}

/**
 * Build the pruning tables. Takes roughly a second and only needs doing once
 * per process, so call it early — during a scan, say — rather than making the
 * user wait at the moment they ask for a solution.
 */
export async function initKociemba(): Promise<void> {
  if (solverReady) return
  const Cube = await loadCubeJs()
  Cube.initSolver()
  solverReady = true
}

export function isKociembaReady(): boolean {
  return solverReady
}

export class KociembaError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'KociembaError'
  }
}

/**
 * Find a near-optimal solution.
 *
 * Validates first: the underlying library's behaviour on an unsolvable cube is
 * not defined, and a clear error here beats a confusing one later.
 */
export async function solveKociemba(state: CubeState): Promise<Move[]> {
  const validation = validate(state)
  if (!validation.valid) {
    throw new KociembaError(
      `Cannot solve an invalid cube: ${validation.issues.map((i) => i.message).join(' ')}`,
    )
  }

  // Short-circuit the degenerate case. Handed an already-solved cube, cubejs
  // returns a fourteen-move sequence that happens to be the identity — correct,
  // but absurd to present to someone whose cube is finished.
  if (isSolved(state)) return []

  await initKociemba()
  const Cube = await loadCubeJs()

  const cube = Cube.fromString(toFaceletString(state))
  const solution = cube.solve()
  if (typeof solution !== 'string') {
    throw new KociembaError('Solver returned no solution')
  }

  const moves = solution.trim().length === 0 ? [] : parseMoves(solution)

  // Verify rather than trust. The solver is third-party code operating on a
  // string we generated; checking the result against our own engine costs
  // microseconds and turns a silent wrong answer into a loud one.
  if (!isSolved(applyMoves(state, moves))) {
    throw new KociembaError('Solver returned a sequence that does not solve the cube')
  }

  return moves
}
