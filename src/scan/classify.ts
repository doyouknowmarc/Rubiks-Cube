/**
 * Turning 54 photographed patches into 54 sticker colours.
 *
 * The naive approach — decide each sticker's colour on its own, by nearest hue
 * or nearest reference colour — is what most tutorials show and it is
 * unreliable in exactly the situations people actually scan in: warm indoor
 * light, a lamp to one side, a phone that auto-exposes each face differently.
 *
 * This module instead uses three pieces of information the naive approach
 * throws away:
 *
 *   1. **The centres are known.** Centres never move relative to one another,
 *      so the six centre patches *are* the six colours, photographed under this
 *      exact lighting on this exact cube. They make far better references than
 *      any hard-coded table of what "orange" looks like.
 *
 *   2. **There are exactly nine of each colour.** Always. This is a hard
 *      constraint, and enforcing it globally rules out whole classes of error
 *      that per-sticker classification cannot even detect.
 *
 *   3. **Stickers compete.** A patch that is a mediocre match for orange
 *      becomes strong evidence for red once a better orange candidate appears.
 *      Only a global assignment can use this.
 *
 * The result is a solved transportation problem rather than 54 independent
 * guesses, plus a per-sticker confidence that tells the UI which stickers to
 * flag for the user to check.
 */

import { CENTRE_INDICES, TOTAL_FACELETS } from '../cube/constants'
import { FACES, type Colour } from '../cube/types'
import { type Facelets } from '../cube/facelets'
import { solveBalancedAssignment } from './assignment'
import {
  type Lab,
  type Rgb,
  colourDistance,
  normaliseLightness,
  rgbToLab,
} from './colour'

export interface ClassifiedSticker {
  readonly index: number
  readonly colour: Colour
  /**
   * 0 to 1. Derived from how much better the chosen colour fits than the
   * runner-up: a patch that is much closer to green than to anything else
   * scores near 1, one that sits midway between red and orange scores near 0.
   */
  readonly confidence: number
  /** The runner-up, which is what the sticker would become if corrected. */
  readonly alternative: Colour
  readonly sampled: Rgb
}

export interface ClassificationResult {
  readonly facelets: Facelets
  readonly stickers: readonly ClassifiedSticker[]
  /** Indices whose confidence falls below `lowConfidenceThreshold`. */
  readonly lowConfidence: ReadonlySet<number>
  /** Mean confidence across all 54, a single number for "how did the scan go". */
  readonly meanConfidence: number
}

/**
 * Below this, a sticker gets flagged for the user to confirm.
 *
 * Chosen to err toward flagging: a false alarm costs one glance at a
 * highlighted square, while a missed error costs a wrong solution and a user
 * with no idea why their cube will not solve.
 */
export const LOW_CONFIDENCE_THRESHOLD = 0.28

export interface ClassifyOptions {
  /**
   * Sampled colours, one per facelet index, in the engine's URFDLB order.
   * Length must be 54.
   */
  readonly samples: readonly Rgb[]
  readonly lowConfidenceThreshold?: number
  /**
   * How many times to refine the reference colours. See REFINEMENT_PASSES.
   * Zero means classify against the raw centres alone.
   */
  readonly refinementPasses?: number
}

/**
 * How many times to recompute the reference colours and reassign.
 *
 * The first pass classifies against the six centre patches. But a centre is a
 * single measurement from a single photograph, and if that one patch caught a
 * highlight then every sticker of that colour is being compared against a bad
 * reference.
 *
 * So after assigning, each colour's reference is replaced by the mean of the
 * nine patches assigned to it, and the assignment is run again — the same idea
 * as k-means, except that the cluster sizes are pinned at nine so it cannot
 * collapse two colours into one. Averaging nine measurements instead of trusting
 * one is a large gain in noisy light, and it converges within two or three
 * passes; more than that changes nothing.
 */
const REFINEMENT_PASSES = 3

export function classifyStickers({
  samples,
  lowConfidenceThreshold = LOW_CONFIDENCE_THRESHOLD,
  refinementPasses = REFINEMENT_PASSES,
}: ClassifyOptions): ClassificationResult {
  if (samples.length !== TOTAL_FACELETS) {
    throw new Error(`Expected ${TOTAL_FACELETS} samples, got ${samples.length}`)
  }

  // Normalise each face against its own mean lightness, so a face the camera
  // exposed brightly does not have all nine of its stickers read as paler
  // versions of themselves.
  const labs = new Array<Lab>(TOTAL_FACELETS)
  for (let face = 0; face < FACES.length; face++) {
    const start = face * 9
    const faceLabs = samples.slice(start, start + 9).map(rgbToLab)
    const normalised = normaliseLightness(faceLabs)
    for (let cell = 0; cell < 9; cell++) labs[start + cell] = normalised[cell]
  }

  /** Which facelet index holds each face's centre, and vice versa. */
  const centreOf = new Map<number, number>()
  FACES.forEach((face, colour) => centreOf.set(CENTRE_INDICES[face], colour))

  // Start from the centres: they are the six colours by definition, measured on
  // this cube under this lighting.
  let references: Lab[] = FACES.map((face) => labs[CENTRE_INDICES[face]])

  /** Cost of putting each sticker in each colour group, given the references. */
  const buildCosts = (refs: readonly Lab[]): number[][] =>
    labs.map((lab, index) => {
      const row = refs.map((reference) => colourDistance(lab, reference))
      // Pin the centres. They cannot be anything but themselves, so make every
      // other option prohibitively expensive rather than merely unlikely — this
      // also stops a refinement pass from ever drifting a centre off its colour.
      const fixed = centreOf.get(index)
      if (fixed !== undefined) {
        return row.map((value, colour) => (colour === fixed ? 0 : value + 1e6))
      }
      return row
    })

  let costs = buildCosts(references)
  let assignment = solveBalancedAssignment(costs, 9)

  for (let pass = 0; pass < refinementPasses; pass++) {
    // Recompute each reference as the centroid of the nine patches assigned to
    // it, then reassign against the improved references.
    const sums = references.map(() => ({ l: 0, a: 0, b: 0, n: 0 }))
    assignment.forEach((colour, index) => {
      const lab = labs[index]
      sums[colour].l += lab.l
      sums[colour].a += lab.a
      sums[colour].b += lab.b
      sums[colour].n++
    })
    const refined = sums.map((sum, colour) =>
      sum.n === 0
        ? references[colour]
        : { l: sum.l / sum.n, a: sum.a / sum.n, b: sum.b / sum.n },
    )

    const nextCosts = buildCosts(refined)
    const nextAssignment = solveBalancedAssignment(nextCosts, 9)

    const settled = nextAssignment.every((colour, index) => colour === assignment[index])
    references = refined
    costs = nextCosts
    assignment = nextAssignment
    if (settled) break
  }

  const stickers: ClassifiedSticker[] = assignment.map((group, index) => {
    const chosen = FACES[group]
    const row = costs[index]

    // Confidence from the margin to the best *other* colour. Normalised by the
    // spread of this sticker's costs so that it means the same thing whether the
    // photograph was crisp or washed out.
    let bestOther = Number.POSITIVE_INFINITY
    let bestOtherIndex = group
    for (let colour = 0; colour < row.length; colour++) {
      if (colour === group) continue
      if (row[colour] < bestOther) {
        bestOther = row[colour]
        bestOtherIndex = colour
      }
    }
    const chosenCost = row[group]
    const scale = Math.max(bestOther + chosenCost, 1e-6)
    const confidence = Math.max(0, Math.min(1, (bestOther - chosenCost) / scale))

    return {
      index,
      colour: chosen,
      confidence,
      alternative: FACES[bestOtherIndex],
      sampled: samples[index],
    }
  })

  const facelets = stickers.map((sticker) => sticker.colour) as Facelets
  const lowConfidence = new Set(
    stickers.filter((s) => s.confidence < lowConfidenceThreshold).map((s) => s.index),
  )
  const meanConfidence =
    stickers.reduce((total, s) => total + s.confidence, 0) / stickers.length

  return { facelets, stickers, lowConfidence, meanConfidence }
}
