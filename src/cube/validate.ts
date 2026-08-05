/**
 * The laws that decide whether a cube state is reachable.
 *
 * Of the 8! x 3^8 x 12! x 2^12 ways to arrange and twist the pieces, only one
 * in twelve is actually reachable by turning the faces. Three independent
 * constraints each rule out a factor:
 *
 *   - corner twists must sum to 0 mod 3      (factor of 3)
 *   - edge flips must sum to 0 mod 2         (factor of 2)
 *   - corner and edge permutations must have the same parity  (factor of 2)
 *
 * 8! x 3^7 x 12! x 2^11 / 2 = 43,252,003,274,489,856,000 reachable states.
 *
 * These are not arbitrary rules — they are *conserved quantities*. Every one of
 * the six face turns preserves all three, so no sequence of turns can ever
 * break them. That is why you cannot fix a cube that has been pulled apart and
 * reassembled carelessly: it may be sitting in one of the eleven unreachable
 * twelfths of the space, and no amount of turning will get you out.
 *
 * The scanner leans on these hard. A single mis-read sticker will nearly always
 * violate one of them, which turns a silent wrong answer into a precise,
 * actionable error.
 */

import { type CubeState } from './types'
import { CORNER_NAMES, EDGE_NAMES } from './types'

export type ValidationLaw =
  | 'corner-permutation'
  | 'edge-permutation'
  | 'corner-orientation'
  | 'edge-orientation'
  | 'permutation-parity'

export interface ValidationIssue {
  readonly law: ValidationLaw
  readonly message: string
  /** A short, non-technical explanation of what physically went wrong. */
  readonly hint: string
}

export interface ValidationResult {
  readonly valid: boolean
  readonly issues: readonly ValidationIssue[]
}

/**
 * Check a cube state against all solvability laws.
 *
 * Returns every violation found rather than stopping at the first, because a
 * bad scan usually trips several at once and seeing them together is more
 * informative than seeing them one at a time.
 */
export function validate(state: CubeState): ValidationResult {
  const issues: ValidationIssue[] = []

  // --- Law 1 & 2: the permutations must actually be permutations. ---
  const cornerIssue = checkPermutation(state.cp, 8, CORNER_NAMES, 'corner')
  if (cornerIssue) {
    issues.push({
      law: 'corner-permutation',
      message: cornerIssue,
      hint: 'Two slots claim to hold the same corner piece. At least one corner was misread.',
    })
  }

  const edgeIssue = checkPermutation(state.ep, 12, EDGE_NAMES, 'edge')
  if (edgeIssue) {
    issues.push({
      law: 'edge-permutation',
      message: edgeIssue,
      hint: 'Two slots claim to hold the same edge piece. At least one edge was misread.',
    })
  }

  // Parity and orientation sums are meaningless on a malformed permutation.
  if (issues.length > 0) {
    return { valid: false, issues }
  }

  // --- Law 3: corner twists sum to zero, mod 3. ---
  const twistSum = state.co.reduce((a, b) => a + b, 0) % 3
  if (twistSum !== 0) {
    issues.push({
      law: 'corner-orientation',
      message: `Corner twists sum to ${twistSum} (mod 3); a solvable cube must sum to 0.`,
      hint:
        twistSum === 1
          ? 'One corner is twisted clockwise on its own. That is impossible by turning — a corner sticker was probably misread.'
          : 'One corner is twisted anticlockwise on its own. That is impossible by turning — a corner sticker was probably misread.',
    })
  }

  // --- Law 4: edge flips sum to zero, mod 2. ---
  const flipSum = state.eo.reduce((a, b) => a + b, 0) % 2
  if (flipSum !== 0) {
    issues.push({
      law: 'edge-orientation',
      message: 'Edge flips sum to 1 (mod 2); a solvable cube must sum to 0.',
      hint: 'A single edge appears flipped in place. No sequence of turns can do that, so an edge was probably misread.',
    })
  }

  // --- Law 5: the two permutations must share parity. ---
  const cornerParity = permutationParity(state.cp)
  const edgeParity = permutationParity(state.ep)
  if (cornerParity !== edgeParity) {
    issues.push({
      law: 'permutation-parity',
      message: 'Corner and edge permutations have opposite parity.',
      hint:
        'This state needs exactly two pieces swapped and nothing else, which turning cannot produce. ' +
        'Usually it means two stickers of the same colour were swapped during the scan.',
    })
  }

  return { valid: issues.length === 0, issues }
}

/** Convenience wrapper for when you only care yes or no. */
export function isValid(state: CubeState): boolean {
  return validate(state).valid
}

/**
 * The sign of a permutation: 0 if it is a product of an even number of swaps,
 * 1 if odd.
 *
 * Counted by inversions — pairs that appear out of order. Every transposition
 * flips this value, which is precisely why it is a useful invariant.
 *
 * The reason cube parity works: a quarter turn cycles four corners and four
 * edges. A 4-cycle is an odd permutation, so each turn flips both parities at
 * once. They start equal on a solved cube and therefore stay equal forever.
 * Swapping exactly two pieces would change one parity without the other, so it
 * is unreachable.
 */
export function permutationParity(permutation: readonly number[]): 0 | 1 {
  let inversions = 0
  for (let i = 0; i < permutation.length; i++) {
    for (let j = i + 1; j < permutation.length; j++) {
      if (permutation[i] > permutation[j]) inversions++
    }
  }
  return (inversions % 2) as 0 | 1
}

function checkPermutation(
  permutation: readonly number[],
  expectedLength: number,
  names: readonly string[],
  label: string,
): string | null {
  if (permutation.length !== expectedLength) {
    return `Expected ${expectedLength} ${label} slots, found ${permutation.length}.`
  }
  const seen = new Array<number>(expectedLength).fill(0)
  for (const piece of permutation) {
    if (!Number.isInteger(piece) || piece < 0 || piece >= expectedLength) {
      return `Slot holds ${label} index ${piece}, which is out of range.`
    }
    seen[piece]++
  }
  const duplicated = seen
    .map((count, index) => ({ count, index }))
    .filter((entry) => entry.count > 1)
  const missing = seen
    .map((count, index) => ({ count, index }))
    .filter((entry) => entry.count === 0)

  if (duplicated.length > 0) {
    const dupNames = duplicated.map((d) => names[d.index]).join(', ')
    const missNames = missing.map((m) => names[m.index]).join(', ')
    return `${label} ${dupNames} appears more than once; ${missNames} is missing.`
  }
  return null
}
