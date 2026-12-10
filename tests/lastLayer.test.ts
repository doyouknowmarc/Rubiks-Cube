import { describe, expect, it } from 'vitest'
import { Corner, Edge, SOLVED, applyMoves, parseMoves } from '../src/cube'

const run = (algorithm: string) => applyMoves(SOLVED, parseMoves(algorithm))
const LOWER_EDGES = [Edge.DR, Edge.DF, Edge.DL, Edge.DB, Edge.FR, Edge.FL, Edge.BL, Edge.BR]
const LOWER_CORNERS = [Corner.DFR, Corner.DLF, Corner.DBL, Corner.DRB]

describe('beginner last-layer sequences in the guide', () => {
  it('swap yellow edges swaps exactly the front and left top edges', () => {
    const state = run("R U R' U R U2 R' U")
    expect(state.ep.slice(0, 4)).toEqual([Edge.UR, Edge.UL, Edge.UF, Edge.UB])
    expect(state.eo.every((flip) => flip === 0)).toBe(true)
    LOWER_EDGES.forEach((edge) => expect(state.ep[edge]).toBe(edge))
    LOWER_CORNERS.forEach((corner) => expect(state.cp[corner]).toBe(corner))
  })

  it('place yellow corners keeps the front-right corner and every edge', () => {
    const state = run("U R U' L' U R' U' L")
    expect(state.cp[Corner.URF]).toBe(Corner.URF)
    expect(state.co[Corner.URF]).toBe(0)
    expect([state.cp[Corner.UFL], state.cp[Corner.ULB], state.cp[Corner.UBR]]).not.toEqual([Corner.UFL, Corner.ULB, Corner.UBR])
    state.ep.forEach((edge, position) => expect(edge).toBe(position))
    LOWER_CORNERS.forEach((corner) => expect(state.cp[corner]).toBe(corner))
  })

  it("twisting with R' D' R D six times returns the cube to solved", () => {
    expect(run(Array(6).fill("R' D' R D").join(' '))).toEqual(SOLVED)
  })
})
