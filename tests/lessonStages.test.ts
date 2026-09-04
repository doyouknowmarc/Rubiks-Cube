import { describe, expect, it } from 'vitest'

import { LESSONS } from '../src/learn/BeginnerGuide'
import { SOLVED, applyMoves, equals, invertMoves, parseMoves, toFacelets } from '../src/cube'

const targetFor = (index: number) => applyMoves(SOLVED, parseMoves(LESSONS[index].targetAlgorithm))
const startFor = (index: number) => {
  const lesson = LESSONS[index]
  return applyMoves(targetFor(index), invertMoves(parseMoves(lesson.algorithm)))
}

describe('beginner lesson examples', () => {
  it('lands every demonstration on its promised milestone state', () => {
    LESSONS.forEach((lesson, index) => {
      const end = applyMoves(startFor(index), parseMoves(lesson.algorithm))
      expect(equals(end, targetFor(index)), lesson.title).toBe(true)
    })
  })

  it('shows three white cross edges before F2 and four afterward', () => {
    const whiteEdges = [28, 30, 32, 34]
    const before = toFacelets(startFor(0))
    const after = toFacelets(targetFor(0))
    expect(whiteEdges.filter((index) => before[index] === 'D')).toHaveLength(3)
    expect(whiteEdges.every((index) => after[index] === 'D')).toBe(true)
    expect(after.slice(27, 36).every((colour) => colour === 'D')).toBe(false)
  })

  it('finishes the white layer before teaching the middle', () => {
    expect(toFacelets(targetFor(1)).slice(27, 36).every((colour) => colour === 'D')).toBe(true)
  })

  it('finishes the first two layers while leaving the top unsolved', () => {
    const facelets = toFacelets(targetFor(2))
    expect(facelets.slice(27, 36).every((colour) => colour === 'D')).toBe(true)
    for (const [face, base] of [['R', 9], ['F', 18], ['L', 36], ['B', 45]] as const) {
      expect(facelets.slice(base + 3, base + 9).every((colour) => colour === face)).toBe(true)
    }
    expect(equals(targetFor(2), SOLVED)).toBe(false)
  })

  it('progresses from yellow cross to yellow face to last-layer permutation', () => {
    const yellowCross = toFacelets(targetFor(3))
    expect([1, 3, 4, 5, 7].every((index) => yellowCross[index] === 'U')).toBe(true)
    expect(yellowCross.slice(0, 9).every((colour) => colour === 'U')).toBe(false)

    const yellowFace = toFacelets(targetFor(4))
    expect(yellowFace.slice(0, 9).every((colour) => colour === 'U')).toBe(true)
    expect(equals(targetFor(4), SOLVED)).toBe(false)

    const cornerStart = toFacelets(startFor(5))
    expect(cornerStart.slice(0, 9).every((colour) => colour === 'U')).toBe(true)
    expect(targetFor(5).cp).toEqual(SOLVED.cp)
    expect(targetFor(5).ep).not.toEqual(SOLVED.ep)

    expect(equals(targetFor(6), SOLVED)).toBe(true)
  })
})
