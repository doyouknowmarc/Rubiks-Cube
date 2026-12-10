import { useId } from 'react'
import { formatMove, type Move } from '../cube'

/**
 * A small isometric cube for one move: the layer that turns is highlighted and
 * an arrow wraps around it in the direction of the turn. You look at the cube
 * from the front-right-top corner, the way you would hold it in your hands.
 *
 * 3D space: x runs to the right face, y up to the top face, z toward you
 * (the front face). The cube spans 0–3 on every axis.
 */

type Point3 = readonly [number, number, number]

const SCALE = 13
const COS = Math.cos(Math.PI / 6)
const SIN = Math.sin(Math.PI / 6)
const project = ([x, y, z]: Point3): [number, number] => [(x - z) * COS * SCALE, (x + z) * SIN * SCALE - y * SCALE]
const toPath = (points: readonly Point3[]) => points.map((point, index) => `${index ? 'L' : 'M'}${project(point).map((value) => value.toFixed(2)).join(' ')}`).join(' ')

/** Which cells belong to the turning layer, judged by each cell's centre. */
const IN_LAYER: Record<Move['face'], (centre: Point3) => boolean> = {
  R: ([x]) => x > 2, L: ([x]) => x < 1,
  U: ([, y]) => y > 2, D: ([, y]) => y < 1,
  F: ([, , z]) => z > 2, B: ([, , z]) => z < 1,
}

/** Arrow paths for the clockwise turn; the counter-clockwise turn runs them backwards. */
const arc = (from: number, to: number): Point3[] => Array.from({ length: 19 }, (_, index) => {
  const angle = from + ((to - from) * index) / 18
  return [1.5 + Math.cos(angle) * 1.05, 1.5 + Math.sin(angle) * 1.05, 3.02] as const
})
const CLOCKWISE_PATH: Record<Move['face'], readonly Point3[]> = {
  R: [[2.5, 0.35, 3.02], [2.5, 3.02, 3.02], [2.5, 3.02, 1.1]],
  L: [[0.5, 3.02, 1.1], [0.5, 3.02, 3.02], [0.5, 0.35, 3.02]],
  U: [[3.02, 2.5, 0.9], [3.02, 2.5, 3.02], [0.35, 2.5, 3.02]],
  D: [[0.35, 0.5, 3.02], [3.02, 0.5, 3.02], [3.02, 0.5, 0.9]],
  F: arc(Math.PI * 0.85, -Math.PI * 0.6),
  B: [[3.02, 0.35, 0.5], [3.02, 3.02, 0.5], [0.35, 3.02, 0.5]],
}

/** What the move does, from where you are looking. */
const DESCRIPTION: Record<Move['face'], readonly [string, string, string]> = {
  R: ['Right side up', 'Right side twice', 'Right side down'],
  L: ['Left side down', 'Left side twice', 'Left side up'],
  U: ['Top to the left', 'Top twice', 'Top to the right'],
  D: ['Bottom to the right', 'Bottom twice', 'Bottom to the left'],
  F: ['Front clockwise', 'Front twice', 'Front anticlockwise'],
  B: ['Back: top goes left', 'Back twice', 'Back: top goes right'],
}

export const describeMove = (move: Move): string => DESCRIPTION[move.face][move.amount - 1]

interface Sticker { points: Point3[]; centre: Point3 }

function stickers(): Sticker[] {
  const cells: Sticker[] = []
  for (let a = 0; a < 3; a += 1) for (let b = 0; b < 3; b += 1) {
    cells.push({ points: [[a, b, 3], [a + 1, b, 3], [a + 1, b + 1, 3], [a, b + 1, 3]], centre: [a + 0.5, b + 0.5, 3] })
    cells.push({ points: [[3, b, a], [3, b, a + 1], [3, b + 1, a + 1], [3, b + 1, a]], centre: [3, b + 0.5, a + 0.5] })
    cells.push({ points: [[a, 3, b], [a + 1, 3, b], [a + 1, 3, b + 1], [a, 3, b + 1]], centre: [a + 0.5, 3, b + 0.5] })
  }
  return cells
}
const STICKERS = stickers()

export function MoveIcon({ move, size = 64 }: { move: Move; size?: number }) {
  const inLayer = IN_LAYER[move.face]
  const clockwise = CLOCKWISE_PATH[move.face]
  const path = toPath(move.amount === 3 ? [...clockwise].reverse() : clockwise)
  const id = `move-arrow-${useId().replace(/:/g, '')}`
  return (
    <svg className="move-icon" viewBox="-44 -44 88 88" width={size} height={size} role="img" aria-label={`${formatMove(move)}: ${describeMove(move)}`}>
      <defs>
        <marker id={id} viewBox="0 0 10 10" refX="5" refY="5" markerWidth="3.2" markerHeight="3.2" orient="auto-start-reverse">
          <path d="M0 0 L10 5 L0 10 z" className="move-icon-head" />
        </marker>
      </defs>
      {STICKERS.map((sticker, index) => (
        <path key={index} d={`${toPath(sticker.points)} Z`} className={inLayer(sticker.centre) ? 'move-icon-layer' : 'move-icon-rest'} />
      ))}
      <path d={path} className="move-icon-arrow-halo" />
      <path d={path} className="move-icon-arrow" markerEnd={`url(#${id})`} />
      {move.amount === 2 && <g className="move-icon-twice"><circle cx="31" cy="-31" r="10" /><text x="31" y="-27.5" textAnchor="middle">2×</text></g>}
    </svg>
  )
}
