import { describe, expect, it } from 'vitest'

import {
  DEFAULT_SCHEME,
  FACES,
  SOLVED,
  applyMoves,
  randomScramble,
  toFacelets,
  type Face,
} from '../src/cube'
import { FaceRecogniser, arrowDirection, describeHint, turnHint } from '../src/guide/faceDetect'
import { type Rgb } from '../src/scan/colour'

function seededRandom(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0
    return state / 0x100000000
  }
}

function hexToRgb(hex: string): Rgb {
  return {
    r: parseInt(hex.slice(1, 3), 16),
    g: parseInt(hex.slice(3, 5), 16),
    b: parseInt(hex.slice(5, 7), 16),
  }
}

describe('recognising the visible face from its centre', () => {
  const random = seededRandom(4242)
  const state = applyMoves(SOLVED, randomScramble(25, random))
  const facelets = toFacelets(state)
  const samples = facelets.map((colour) => hexToRgb(DEFAULT_SCHEME[colour]))
  const recogniser = new FaceRecogniser(samples, facelets)

  it('identifies every face from a clean centre sample', () => {
    for (const face of FACES) {
      const guess = recogniser.identify(hexToRgb(DEFAULT_SCHEME[face]))
      expect(guess.face).toBe(face)
      expect(guess.confidence).toBeGreaterThan(0.3)
    }
  })

  it('still identifies faces through a colour cast and noise', () => {
    const jitter = seededRandom(99)
    for (const face of FACES) {
      const base = hexToRgb(DEFAULT_SCHEME[face])
      const noisy: Rgb = {
        r: Math.min(255, base.r * 1.12 + (jitter() - 0.5) * 30),
        g: Math.min(255, base.g * 0.97 + (jitter() - 0.5) * 30),
        b: Math.min(255, base.b * 0.8 + (jitter() - 0.5) * 30),
      }
      expect(recogniser.identify(noisy).face).toBe(face)
    }
  })

  /**
   * Pins down what confidence does NOT mean, so nobody later mistakes it for a
   * cube detector.
   *
   * A mid-grey is not a sticker at all, but it is far closer to the white
   * reference than to any other, so the *relative* margin is wide and confidence
   * comes out high. This is by design — see the note on FaceGuess.confidence for
   * why an absolute distance gate cannot fix it (a beige wall lands nearer white
   * than a tungsten-lit white sticker does).
   */
  it('is a relative measure, and cannot tell a non-sticker from a sticker', () => {
    const guess = recogniser.identify({ r: 128, g: 128, b: 128 })
    expect(guess.face).toBe('D')
    expect(guess.confidence).toBeGreaterThan(0.3)
  })

  it('reports low confidence for a colour sitting between two references', () => {
    // Halfway between red and orange — the genuinely ambiguous case, and the one
    // the margin measure is actually for.
    const red = hexToRgb(DEFAULT_SCHEME.L)
    const orange = hexToRgb(DEFAULT_SCHEME.R)
    const between: Rgb = {
      r: (red.r + orange.r) / 2,
      g: (red.g + orange.g) / 2,
      b: (red.b + orange.b) / 2,
    }
    expect(recogniser.identify(between).confidence).toBeLessThan(0.2)
  })

  it('rejects the wrong number of samples', () => {
    expect(() => new FaceRecogniser([], facelets)).toThrow(/54 samples/)
  })
})

describe('turn hints', () => {
  it('says nothing to do when the right face is already showing', () => {
    expect(turnHint('F', 'F')).toEqual({ kind: 'already-there' })
  })

  it('sends you round the ring the short way', () => {
    // Turning the cube left brings the face on its right toward you.
    expect(turnHint('F', 'R')).toEqual({ kind: 'turn', direction: 'left', quarters: 1 })
    expect(turnHint('F', 'L')).toEqual({ kind: 'turn', direction: 'right', quarters: 1 })
    expect(turnHint('F', 'B')).toEqual({ kind: 'turn', direction: 'left', quarters: 2 })
  })

  it('never asks for more than a half turn around the ring', () => {
    const sides: Face[] = ['F', 'R', 'B', 'L']
    for (const from of sides) {
      for (const to of sides) {
        const hint = turnHint(from, to)
        if (hint.kind === 'turn') expect(hint.quarters).toBeLessThanOrEqual(2)
      }
    }
  })

  it('asks for a tilt to reach the top or bottom', () => {
    for (const from of ['F', 'R', 'B', 'L'] as Face[]) {
      expect(turnHint(from, 'U')).toEqual({ kind: 'tilt', direction: 'down' })
      expect(turnHint(from, 'D')).toEqual({ kind: 'tilt', direction: 'up' })
    }
  })

  it('tilts back the other way when leaving the top or bottom', () => {
    expect(turnHint('U', 'F')).toEqual({ kind: 'tilt', direction: 'up' })
    expect(turnHint('D', 'F')).toEqual({ kind: 'tilt', direction: 'down' })
  })

  it('always produces a usable instruction', () => {
    for (const from of FACES) {
      for (const to of FACES) {
        const text = describeHint(turnHint(from, to), 'green')
        expect(text.length).toBeGreaterThan(10)
        expect(text).toMatch(/\.$/)
      }
    }
  })
})

describe('arrow direction', () => {
  it('maps notation to what the user sees', () => {
    expect(arrowDirection(1)).toBe('clockwise')
    expect(arrowDirection(2)).toBe('half')
    expect(arrowDirection(3)).toBe('anticlockwise')
  })
})
