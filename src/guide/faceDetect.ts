/**
 * Working out which face of the cube the camera is looking at.
 *
 * This is the trick that lets the guidance overlay feel like it understands what
 * it is seeing, without any 3D tracking at all.
 *
 * The naive approach to camera guidance is to track the cube's pose — detect its
 * corners each frame, solve for rotation and translation, and render arrows
 * welded to the physical object. That is a genuinely hard computer-vision
 * problem: a small, textureless, self-occluding cube held in moving fingers
 * defeats most trackers, and the ones that cope are neither small nor fast.
 *
 * But we do not actually need the pose. We need one bit of information: *which
 * face is toward me?* And that is nearly free, because **centre stickers never
 * move relative to each other**. The centre of whichever face is pointing at the
 * camera is a single, unambiguous colour sample, and it names the face outright.
 *
 * No tracking, no pose estimation, no drift, no per-frame failure modes. One
 * colour lookup per frame.
 */

import { CENTRE_INDICES } from '../cube/constants'
import { FACES, type Face } from '../cube/types'
import { colourDistance, rgbToLab, type Lab, type Rgb } from '../scan/colour'
import { type Facelets } from '../cube/facelets'

export interface FaceGuess {
  readonly face: Face
  /**
   * 0 to 1, from the margin between the best and second-best match.
   *
   * This is a *relative* measure — "how much better does this fit one colour
   * than any other" — and it is important to be clear about what it therefore
   * cannot tell you: whether the sample is a cube sticker at all.
   *
   * An absolute distance threshold was tried and does not work. Measured against
   * this colour scheme, a beige wall sits about 15 units from the white
   * reference, while a genuine white sticker under a strong tungsten cast can sit
   * 65 units away. Any cutoff that admits the real sticker also admits the wall.
   * The cause is structural: white is a low-chroma reference, and most things
   * that are not cubes — walls, hands, tables — are also low-chroma, so they
   * cluster near it.
   *
   * That is an acceptable limitation here, because this class answers a narrower
   * question than it might appear: *given that the user is pointing the camera at
   * their cube*, which of the six faces is toward me? It is not a cube detector,
   * and it is not used as one. Point it at a wall and it will happily say
   * "white", which costs nothing — the user simply points it back at the cube.
   */
  readonly confidence: number
}

/**
 * Reference colours for the six faces, learned during the scan.
 *
 * Built from the scan rather than hard-coded, for the same reason the classifier
 * uses the centres as seeds: these are the actual colours of this cube under this
 * lighting, which beats any table of what "orange" is supposed to look like.
 */
export class FaceRecogniser {
  private readonly references: { face: Face; lab: Lab }[]

  constructor(samples: readonly Rgb[], facelets: Facelets) {
    if (samples.length !== 54) {
      throw new Error(`FaceRecogniser needs 54 samples, got ${samples.length}`)
    }
    // Average every sticker of a given colour, not just its centre — nine
    // measurements are a steadier reference than one.
    const sums = new Map<Face, { l: number; a: number; b: number; n: number }>()
    for (const face of FACES) sums.set(face, { l: 0, a: 0, b: 0, n: 0 })

    samples.forEach((rgb, index) => {
      const colour = facelets[index]
      const lab = rgbToLab(rgb)
      const entry = sums.get(colour)
      if (!entry) return
      entry.l += lab.l
      entry.a += lab.a
      entry.b += lab.b
      entry.n++
    })

    this.references = FACES.map((face) => {
      const sum = sums.get(face)!
      // Fall back to the centre alone if a colour somehow went unassigned.
      if (sum.n === 0) {
        return { face, lab: rgbToLab(samples[CENTRE_INDICES[face]]) }
      }
      return { face, lab: { l: sum.l / sum.n, a: sum.a / sum.n, b: sum.b / sum.n } }
    })
  }

  /** Identify the face from the colour of its centre sticker. */
  identify(centreSample: Rgb): FaceGuess {
    const lab = rgbToLab(centreSample)
    const scored = this.references
      .map((reference) => ({
        face: reference.face,
        distance: colourDistance(lab, reference.lab),
      }))
      .sort((a, b) => a.distance - b.distance)

    const best = scored[0]
    const runnerUp = scored[1]
    const scale = Math.max(best.distance + runnerUp.distance, 1e-6)
    return {
      face: best.face,
      confidence: Math.max(0, Math.min(1, (runnerUp.distance - best.distance) / scale)),
    }
  }
}

/**
 * Which way the user should turn the cube to bring `target` into view.
 *
 * Only the four side faces form a simple ring, so those get a precise "turn it
 * left/right" instruction. Reaching the top or bottom needs a tilt, and going
 * between two opposite side faces is half a turn either way.
 */
export type TurnHint =
  | { readonly kind: 'already-there' }
  | { readonly kind: 'turn'; readonly direction: 'left' | 'right'; readonly quarters: 1 | 2 }
  | { readonly kind: 'tilt'; readonly direction: 'up' | 'down' }

/** The four side faces, clockwise as seen from above. */
const SIDE_RING: readonly Face[] = ['F', 'R', 'B', 'L']

export function turnHint(visible: Face, target: Face): TurnHint {
  if (visible === target) return { kind: 'already-there' }

  // Getting to the top or bottom is always a tilt, wherever you are now.
  if (target === 'U') return { kind: 'tilt', direction: 'down' }
  if (target === 'D') return { kind: 'tilt', direction: 'up' }

  // Coming back from the top or bottom is the opposite tilt.
  if (visible === 'U') return { kind: 'tilt', direction: 'up' }
  if (visible === 'D') return { kind: 'tilt', direction: 'down' }

  const from = SIDE_RING.indexOf(visible)
  const to = SIDE_RING.indexOf(target)
  const step = (to - from + 4) % 4
  if (step === 2) return { kind: 'turn', direction: 'left', quarters: 2 }
  // Turning the cube to the left brings the face on its right into view.
  return step === 1
    ? { kind: 'turn', direction: 'left', quarters: 1 }
    : { kind: 'turn', direction: 'right', quarters: 1 }
}

/**
 * Plain-English version of a hint.
 *
 * Phrased by colour rather than by face letter throughout: "the green face" is
 * something the user can act on, whereas "the F face" requires them to already
 * know how the cube is oriented, which is exactly what they are trying to work
 * out.
 */
export function describeHint(hint: TurnHint, colourName: string): string {
  switch (hint.kind) {
    case 'already-there':
      return `You are looking at the ${colourName} face — this is the one to turn.`
    case 'tilt':
      return hint.direction === 'down'
        ? `Tip the cube forwards to bring the ${colourName} face into view.`
        : `Tip the cube backwards to bring the ${colourName} face into view.`
    case 'turn':
      return hint.quarters === 2
        ? `Turn the cube half way round to find the ${colourName} face — it is on the far side.`
        : `Turn the cube a quarter turn to the ${hint.direction} to bring the ${colourName} face into view.`
  }
}

/**
 * Which way a face turn appears to go on screen, given that you are looking
 * straight at that face.
 *
 * Notation is always defined looking *at* the face from outside, which is why
 * `L` and `R` seem to go opposite ways when you watch the whole cube. If the
 * user is holding the target face toward the camera, then clockwise on screen is
 * clockwise in the notation — no conversion needed, which is the other reason
 * this approach stays simple.
 */
export function arrowDirection(amount: 1 | 2 | 3): 'clockwise' | 'anticlockwise' | 'half' {
  return amount === 1 ? 'clockwise' : amount === 2 ? 'half' : 'anticlockwise'
}
