/**
 * The Hungarian algorithm — minimum-cost perfect matching on a square cost
 * matrix, in O(n^3).
 *
 * This is the Jonker-Volgenant shortest-augmenting-path formulation. It is
 * lifted from the standard published version deliberately: a hand-rolled
 * matching algorithm is very easy to get *nearly* right, and "nearly right"
 * here means occasionally returning a suboptimal assignment that would show up
 * as a mysterious one-in-fifty bad scan.
 *
 * The algorithm maintains potentials `u` and `v` such that
 * `cost[i][j] - u[i] - v[j] >= 0` for all i, j, with equality on matched pairs.
 * Each iteration adds one row to the matching by finding the shortest augmenting
 * path in the reduced-cost graph, then shifts the potentials so that path
 * becomes tight. When every row is matched the potentials certify optimality.
 */

/**
 * Solve the assignment problem.
 *
 * @param cost `cost[i][j]` is the price of assigning row i to column j.
 *             Must be square, and finite.
 * @returns `assignment[i]` is the column matched to row i.
 */
export function solveAssignment(cost: readonly (readonly number[])[]): number[] {
  const n = cost.length
  if (n === 0) return []
  for (const row of cost) {
    if (row.length !== n) {
      throw new Error(`solveAssignment requires a square matrix; got ${n}x${row.length}`)
    }
  }

  const INF = Number.POSITIVE_INFINITY

  // One-indexed internally, with index 0 used as a sentinel — this is what makes
  // the published formulation compact, so it is kept rather than reworked.
  const u = new Float64Array(n + 1)
  const v = new Float64Array(n + 1)
  /** `match[j]` is the row currently matched to column j (0 = none). */
  const match = new Int32Array(n + 1)
  /** Backtracking pointers for the augmenting path. */
  const previous = new Int32Array(n + 1)

  const minReduced = new Float64Array(n + 1)
  const used = new Uint8Array(n + 1)

  for (let row = 1; row <= n; row++) {
    match[0] = row
    let column = 0
    minReduced.fill(INF)
    used.fill(0)

    // Grow a shortest-path tree from `row` until it reaches a free column.
    do {
      used[column] = 1
      const currentRow = match[column]
      let delta = INF
      let nextColumn = 0

      for (let j = 1; j <= n; j++) {
        if (used[j]) continue
        const reduced = cost[currentRow - 1][j - 1] - u[currentRow] - v[j]
        if (reduced < minReduced[j]) {
          minReduced[j] = reduced
          previous[j] = column
        }
        if (minReduced[j] < delta) {
          delta = minReduced[j]
          nextColumn = j
        }
      }

      // Shift the potentials so the chosen edge becomes tight.
      for (let j = 0; j <= n; j++) {
        if (used[j]) {
          u[match[j]] += delta
          v[j] -= delta
        } else {
          minReduced[j] -= delta
        }
      }
      column = nextColumn
    } while (match[column] !== 0)

    // Walk the path back, flipping matched and unmatched edges.
    do {
      const parent = previous[column]
      match[column] = match[parent]
      column = parent
    } while (column !== 0)
  }

  const assignment = new Array<number>(n).fill(-1)
  for (let j = 1; j <= n; j++) {
    if (match[j] > 0) assignment[match[j] - 1] = j - 1
  }
  return assignment
}

/**
 * Assign items to categories with a fixed quota per category.
 *
 * This is the shape the cube scanner needs: 54 stickers, 6 colours, exactly 9 of
 * each. Modelled by giving each category `quota` columns of its own — a
 * "transportation problem" turned into a plain square assignment.
 *
 * Solving it as a *global* optimisation is the single biggest robustness win in
 * the whole scanner. Classifying each sticker independently throws away the two
 * facts that make the problem easy: that there are exactly nine of each colour,
 * and that a sticker which is a poor match for orange is thereby better evidence
 * for red. A per-sticker nearest-colour rule will happily return eleven oranges
 * and seven reds; this cannot.
 *
 * @param costs `costs[i][c]` is the cost of putting item i in category c.
 * @param quota how many items each category must receive.
 */
export function solveBalancedAssignment(
  costs: readonly (readonly number[])[],
  quota: number,
): number[] {
  const items = costs.length
  const categories = costs[0]?.length ?? 0
  if (items !== categories * quota) {
    throw new Error(
      `Balanced assignment needs items === categories * quota; ` +
        `got ${items} items, ${categories} categories, quota ${quota}`,
    )
  }

  // Expand each category into `quota` identical columns.
  const expanded: number[][] = costs.map((row) => {
    const wide = new Array<number>(items)
    for (let category = 0; category < categories; category++) {
      for (let copy = 0; copy < quota; copy++) {
        wide[category * quota + copy] = row[category]
      }
    }
    return wide
  })

  return solveAssignment(expanded).map((column) => Math.floor(column / quota))
}
