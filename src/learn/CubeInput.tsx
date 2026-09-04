import { useEffect, useMemo, useState } from 'react'

import {
  CENTRE_INDICES,
  DEFAULT_COLOUR_NAMES,
  DEFAULT_SCHEME,
} from '../cube/constants'
import {
  FACES,
  FaceletError,
  fromFacelets,
  toFacelets,
  validate,
  type Colour,
  type CubeState,
  type Face,
  type Facelets,
} from '../cube'

const FACE_POSITIONS: Record<Face, string> = {
  U: 'top', R: 'right', F: 'front', D: 'bottom', L: 'left', B: 'back',
}

export function CubeInput({ state, onCancel, onUse }: {
  state: CubeState
  onCancel: () => void
  onUse: (state: CubeState) => void
}) {
  const [facelets, setFacelets] = useState<Facelets>(() => toFacelets(state))
  const [selected, setSelected] = useState<Colour>('U')
  const [error, setError] = useState('')
  const [suspect, setSuspect] = useState<Set<number>>(new Set())

  useEffect(() => {
    setFacelets(toFacelets(state))
    setError('')
    setSuspect(new Set())
  }, [state])

  const counts = useMemo(() => Object.fromEntries(
    FACES.map((face) => [face, facelets.filter((colour) => colour === face).length]),
  ) as Record<Face, number>, [facelets])

  const paint = (index: number) => {
    if (Object.values(CENTRE_INDICES).includes(index)) return
    setFacelets((current) => current.map((colour, i) => i === index ? selected : colour))
    setError('')
    setSuspect(new Set())
  }

  const useCube = () => {
    const wrongCount = FACES.find((face) => counts[face] !== 9)
    if (wrongCount) {
      setError(`You need exactly 9 ${DEFAULT_COLOUR_NAMES[wrongCount]} stickers. You currently have ${counts[wrongCount]}.`)
      return
    }

    try {
      const next = fromFacelets(facelets)
      const result = validate(next)
      if (!result.valid) {
        setError(result.issues[0]?.hint ?? 'This sticker layout cannot occur on a real cube.')
        return
      }
      onUse(next)
    } catch (caught) {
      if (caught instanceof FaceletError) {
        setError(caught.message)
        setSuspect(new Set(caught.indices))
      } else {
        setError('This sticker layout cannot occur on a real cube. Check the highlighted pieces.')
      }
    }
  }

  return (
    <div className="cube-entry">
      <div className="cube-entry-head">
        <div><p className="eyebrow">Enter your cube</p><h3>Match every sticker</h3></div>
        <button className="text-button" onClick={onCancel}>Close</button>
      </div>
      <p className="cube-entry-help">Hold yellow on top and green facing you. Choose a colour, then tap the stickers in the unfolded net. Centre stickers stay fixed.</p>
      <div className="colour-palette" aria-label="Sticker colour">
        {FACES.map((face) => (
          <button
            key={face}
            className={selected === face ? 'selected' : ''}
            aria-pressed={selected === face}
            onClick={() => setSelected(face)}
          >
            <i style={{ background: DEFAULT_SCHEME[face] }} />
            <span>{DEFAULT_COLOUR_NAMES[face]} <small>{counts[face]}/9</small></span>
          </button>
        ))}
      </div>
      <div className="cube-net" aria-label="Editable unfolded cube">
        {FACES.map((face) => {
          const start = FACES.indexOf(face) * 9
          return (
            <div className={`cube-net-face face-${face}`} key={face}>
              <span>{FACE_POSITIONS[face]}</span>
              <div>
                {facelets.slice(start, start + 9).map((colour, offset) => {
                  const index = start + offset
                  const centre = CENTRE_INDICES[face] === index
                  return (
                    <button
                      key={index}
                      type="button"
                      className={suspect.has(index) ? 'suspect' : ''}
                      disabled={centre}
                      aria-label={`${FACE_POSITIONS[face]} sticker ${offset + 1}: ${DEFAULT_COLOUR_NAMES[colour]}`}
                      onClick={() => paint(index)}
                      style={{ background: DEFAULT_SCHEME[colour] }}
                    />
                  )
                })}
              </div>
            </div>
          )
        })}
      </div>
      {error && <p className="cube-entry-error" role="alert">{error}</p>}
      <div className="cube-entry-actions">
        <button className="button primary" onClick={useCube}>Build my guide</button>
        <button className="button secondary" onClick={() => setFacelets(toFacelets(state))}>Undo changes</button>
      </div>
    </div>
  )
}
