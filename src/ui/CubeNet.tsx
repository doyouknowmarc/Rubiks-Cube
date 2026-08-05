/**
 * The unfolded cube net: 54 tappable stickers.
 *
 * This is the app's escape hatch, and it is not optional. Every camera-based
 * cube scanner misreads a sticker sometimes — orange in warm light, white in
 * shadow — and without a way to correct it by hand the user is simply stuck with
 * a wrong answer they cannot diagnose. The net also doubles as full manual
 * entry, which means the solver is usable before the camera exists at all.
 *
 * Faces are laid out in the conventional cross so the spatial relationships are
 * readable:
 *
 *          U
 *      L   F   R   B
 *          D
 */

import { CENTRE_INDICES, DEFAULT_COLOUR_NAMES, DEFAULT_SCHEME } from '../cube/constants'
import { FACES, type Colour, type Face } from '../cube/types'
import { type Facelets } from '../cube/facelets'

export interface CubeNetProps {
  readonly facelets: Facelets
  /** Called with the facelet index and the colour it should become. */
  readonly onChange?: (index: number, colour: Colour) => void
  /** Facelet indices the validator blamed — outlined in red. */
  readonly suspect?: ReadonlySet<number>
  /** Facelet indices the scanner was unsure about — outlined in amber. */
  readonly lowConfidence?: ReadonlySet<number>
  readonly colourScheme?: Record<Face, string>
  readonly readOnly?: boolean
}

/** Grid position of each face within the 4-column net. */
const LAYOUT: readonly { face: Face; column: number; row: number }[] = [
  { face: 'U', column: 2, row: 1 },
  { face: 'L', column: 1, row: 2 },
  { face: 'F', column: 2, row: 2 },
  { face: 'R', column: 3, row: 2 },
  { face: 'B', column: 4, row: 2 },
  { face: 'D', column: 2, row: 3 },
]

export function CubeNet({
  facelets,
  onChange,
  suspect,
  lowConfidence,
  colourScheme = DEFAULT_SCHEME,
  readOnly = false,
}: CubeNetProps) {
  /** Advance a sticker to the next colour in the fixed face order. */
  function cycle(index: number) {
    if (readOnly || !onChange) return
    const current = facelets[index]
    const position = FACES.indexOf(current)
    const next = FACES[(position + 1) % FACES.length]
    onChange(index, next)
  }

  return (
    <div className="net" role="group" aria-label="Cube net — tap a sticker to change its colour">
      {LAYOUT.map(({ face, column, row }) => (
        <div
          key={face}
          className="net-face"
          style={{ gridColumn: column, gridRow: row }}
          aria-label={`${face} face`}
        >
          {Array.from({ length: 9 }, (_, cell) => {
            const index = FACES.indexOf(face) * 9 + cell
            const colour = facelets[index]
            const isCentre = index === CENTRE_INDICES[face]
            const classes = ['net-cell']
            // Centres define the colour scheme, so they are fixed by
            // definition — letting someone edit one would make the cube
            // meaningless rather than merely wrong.
            if (isCentre) classes.push('centre')
            if (suspect?.has(index)) classes.push('suspect')
            else if (lowConfidence?.has(index)) classes.push('low-confidence')

            return (
              <button
                key={index}
                type="button"
                className={classes.join(' ')}
                style={{ background: colourScheme[colour] }}
                onClick={() => !isCentre && cycle(index)}
                disabled={readOnly || isCentre}
                title={
                  isCentre
                    ? `${face} centre — ${DEFAULT_COLOUR_NAMES[face]} (fixed)`
                    : `${face}${cell + 1}: ${DEFAULT_COLOUR_NAMES[colour]} — tap to change`
                }
                aria-label={`${face}${cell + 1}, ${DEFAULT_COLOUR_NAMES[colour]}`}
              />
            )
          })}
        </div>
      ))}
    </div>
  )
}
