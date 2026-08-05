/**
 * Guided six-face capture.
 *
 * The whole flow is built around one assumption: **the scan will sometimes be
 * wrong.** So rather than presenting a result and hoping, it classifies, checks
 * against the six solvability laws, flags every sticker it was unsure about, and
 * hands the user an editable net before offering to solve anything. A scanner
 * that is right 99% of the time and silently wrong the other 1% is worse than
 * one that is right 95% of the time and says so.
 *
 * The capture order is chosen so each step is a single, unambiguous physical
 * action — "turn it a quarter to the left" — rather than a described
 * orientation the user has to decode. Four turns around, then two tilts.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import {
  DEFAULT_COLOUR_NAMES,
  FACES,
  FaceletError,
  SOLVED,
  fromFacelets,
  toFacelets,
  validate,
  type Colour,
  type CubeState,
  type Face,
} from '../cube'
import {
  CameraError,
  sampleFace,
  startCamera,
  stopCamera,
  type SampleRegion,
} from '../scan/camera'
import { classifyStickers, type ClassificationResult } from '../scan/classify'
import { type Rgb } from '../scan/colour'
import { CubeNet } from './CubeNet'
import { CubeView } from '../render/CubeView'
import { solveBeginner } from '../cube/solvers/beginner'
import { FaceRecogniser } from '../guide/faceDetect'
import { GuideOverlay } from '../guide/GuideOverlay'

/**
 * The capture sequence. Each entry says which face the camera will see and what
 * the user has to do to get there from the previous step.
 *
 * The instructions assume the standard scheme with white on the bottom, and each
 * one is a relative movement from wherever the cube already is. Telling someone
 * "show me the orange face" requires them to know their colour scheme; telling
 * them "turn it a quarter turn to the left" does not.
 */
interface CaptureStep {
  readonly face: Face
  readonly title: string
  readonly instruction: string
}

const CAPTURE_STEPS: readonly CaptureStep[] = [
  {
    face: 'F',
    title: 'Front',
    instruction:
      'Hold the cube with the white face down and any side facing you. Fill the square with that side, then capture.',
  },
  {
    face: 'R',
    title: 'Right',
    instruction:
      'Keeping white on the bottom, turn the cube a quarter turn to the left, so the face that was on the right now points at you.',
  },
  {
    face: 'B',
    title: 'Back',
    instruction: 'Turn it another quarter turn to the left, still with white on the bottom.',
  },
  {
    face: 'L',
    title: 'Left',
    instruction: 'And another quarter turn to the left.',
  },
  {
    face: 'U',
    title: 'Top',
    instruction:
      'One more quarter turn left to get back to the side you started with. Now tip the cube forwards so the top face points at the camera — the side facing you drops to the bottom of the square.',
  },
  {
    face: 'D',
    title: 'Bottom',
    instruction:
      'Tip the cube back the other way, twice, so the white bottom face points at the camera. The side you started with is now at the top of the square.',
  },
]

/** The alignment box: centred, covering most of the shorter edge. */
const REGION: SampleRegion = { x: 0.5, y: 0.5, size: 0.62 }

type Phase = 'idle' | 'capturing' | 'review' | 'guide'

export function ScanPage() {
  const [phase, setPhase] = useState<Phase>('idle')
  const [stepIndex, setStepIndex] = useState(0)
  /** Sampled colours per face, keyed by face letter. */
  const [captured, setCaptured] = useState<Partial<Record<Face, Rgb[]>>>({})
  const [cameraError, setCameraError] = useState<string | null>(null)
  const [result, setResult] = useState<ClassificationResult | null>(null)
  const [facelets, setFacelets] = useState<Colour[] | null>(null)
  const [editError, setEditError] = useState<string | null>(null)

  const videoRef = useRef<HTMLVideoElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const streamRef = useRef<MediaStream | null>(null)

  const step = CAPTURE_STEPS[stepIndex]

  const stop = useCallback(() => {
    stopCamera(streamRef.current)
    streamRef.current = null
    if (videoRef.current) videoRef.current.srcObject = null
  }, [])

  useEffect(() => stop, [stop])

  const begin = useCallback(async () => {
    setCameraError(null)
    setCaptured({})
    setStepIndex(0)
    setResult(null)
    setFacelets(null)
    try {
      const stream = await startCamera()
      streamRef.current = stream
      setPhase('capturing')
      // The video element only exists once `capturing` renders, so attaching the
      // stream has to wait for that paint.
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream
          void videoRef.current.play()
        }
      })
    } catch (error) {
      setCameraError(
        error instanceof CameraError || error instanceof Error
          ? error.message
          : 'The camera could not be started.',
      )
      setPhase('idle')
    }
  }, [])

  const capture = useCallback(() => {
    const video = videoRef.current
    const canvas = canvasRef.current
    if (!video || !canvas) return

    try {
      const samples = sampleFace(video, REGION, canvas)
      const next = { ...captured, [step.face]: samples }
      setCaptured(next)

      if (stepIndex + 1 < CAPTURE_STEPS.length) {
        setStepIndex(stepIndex + 1)
        return
      }

      // All six faces are in. Assemble them in the engine's URFDLB order and
      // classify all 54 at once — the global step is the whole point, so it
      // cannot happen face by face.
      const classification = classifyStickers({ samples: orderedSamples(next) })
      setResult(classification)
      setFacelets([...classification.facelets])
      setPhase('review')
      stop()
    } catch (error) {
      setCameraError(error instanceof Error ? error.message : 'Could not read the frame.')
    }
  }, [captured, step, stepIndex, stop])

  const retakeAll = useCallback(() => {
    setPhase('idle')
    setResult(null)
    setFacelets(null)
    setCaptured({})
    setStepIndex(0)
    stop()
  }, [stop])

  /** The cube state, if the current net describes a legal one. */
  const parsed = useMemo((): { state: CubeState | null; error: string | null } => {
    if (!facelets) return { state: null, error: null }
    try {
      return { state: fromFacelets(facelets), error: null }
    } catch (error) {
      return {
        state: null,
        error: error instanceof FaceletError ? error.message : 'That is not a valid cube.',
      }
    }
  }, [facelets])

  const validation = useMemo(
    () => (parsed.state ? validate(parsed.state) : null),
    [parsed.state],
  )

  const editSticker = useCallback((index: number, colour: Colour) => {
    setEditError(null)
    setFacelets((current) => {
      if (!current) return current
      const next = [...current]
      next[index] = colour
      return next
    })
  }, [])

  /** Hand the scanned cube to the solver page. */
  const sendToSolver = useCallback(() => {
    if (!parsed.state || !validation?.valid) return
    // The solve page reads its initial state from the hash, which keeps the two
    // pages decoupled and makes a scanned cube shareable as a plain URL.
    const string = toFacelets(parsed.state).join('')
    window.location.hash = `#/solve?cube=${string}`
  }, [parsed.state, validation])

  return (
    <div className="stack">
      {phase === 'idle' && (
        <div className="card">
          <h2>Scan your cube</h2>
          <p className="sub">
            Six photographs, one per face. Hold the cube steady, fill the square, and try to avoid a
            bright light reflecting straight off the stickers.
          </p>
          {cameraError && (
            <div className="notice bad" style={{ marginBottom: 14 }}>
              {cameraError}
            </div>
          )}
          <div className="row">
            <button className="primary" onClick={() => void begin()}>
              Start the camera
            </button>
            <a className="btn" href="#/solve">
              Enter it by hand instead
            </a>
          </div>
          <p className="small faint" style={{ marginTop: 14, marginBottom: 0 }}>
            The camera needs an HTTPS connection. On a phone over your local network that means
            running the dev server behind a tunnel — see the README.
          </p>
        </div>
      )}

      {phase === 'capturing' && (
        <>
          <div className="card">
            <div className="spread" style={{ marginBottom: 6 }}>
              <h2 style={{ margin: 0 }}>
                {step.title} face
              </h2>
              <span className="pill tabular">
                {stepIndex + 1} of {CAPTURE_STEPS.length}
              </span>
            </div>
            <p className="small" style={{ marginBottom: 0 }}>
              {step.instruction}
            </p>
          </div>

          <div className="cube-stage" style={{ position: 'relative', maxHeight: '58dvh' }}>
            <video
              ref={videoRef}
              playsInline
              muted
              autoPlay
              style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
            />
            <AlignmentGrid />
          </div>

          <div className="row">
            <button className="primary" onClick={capture}>
              Capture {step.title.toLowerCase()}
            </button>
            {stepIndex > 0 && (
              <button onClick={() => setStepIndex(stepIndex - 1)}>Back a face</button>
            )}
            <button className="ghost" onClick={retakeAll} style={{ marginLeft: 'auto' }}>
              Cancel
            </button>
          </div>

          {cameraError && <div className="notice bad">{cameraError}</div>}
        </>
      )}

      {phase === 'review' && facelets && result && (
        <div className="grid-2">
          <div className="stack">
            <div className="cube-stage compact">
              <CubeView state={parsed.state ?? SOLVED} />
            </div>
            <div className="row">
              <span className="pill">
                confidence {Math.round(result.meanConfidence * 100)}%
              </span>
              {result.lowConfidence.size > 0 && (
                <span className="pill bad">{result.lowConfidence.size} to check</span>
              )}
              {validation?.valid && <span className="pill good">valid cube</span>}
            </div>
          </div>

          <div className="stack">
            <div className="card">
              <h2>Check the scan</h2>
              <p className="sub">
                Tap any sticker that is wrong to cycle its colour.{' '}
                {result.lowConfidence.size > 0
                  ? 'The dashed squares are the ones the scanner was least sure about — check those first.'
                  : 'Nothing looked ambiguous, but do give it a glance.'}
              </p>
              <CubeNet
                facelets={facelets}
                onChange={editSticker}
                lowConfidence={result.lowConfidence}
              />
            </div>

            {parsed.error && <div className="notice bad">{parsed.error}</div>}
            {editError && <div className="notice warn">{editError}</div>}

            {validation && !validation.valid && (
              <div className="notice bad">
                <strong>Not a solvable cube yet.</strong>
                <ul>
                  {validation.issues.map((issue) => (
                    <li key={issue.law}>{issue.hint}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="row">
              <button
                className="primary"
                onClick={sendToSolver}
                disabled={!validation?.valid}
              >
                Solve on screen
              </button>
              <button onClick={() => setPhase('guide')} disabled={!validation?.valid}>
                Guide me with the camera
              </button>
              <button onClick={() => void begin()}>Scan again</button>
            </div>
          </div>
        </div>
      )}

      {phase === 'guide' && parsed.state && (
        <CameraGuide
          state={parsed.state}
          samples={orderedSamples(captured)}
          facelets={facelets ?? []}
          onClose={() => setPhase('review')}
        />
      )}

      <canvas ref={canvasRef} className="hidden" />

      {phase === 'capturing' && <CapturedSoFar captured={captured} />}
    </div>
  )
}

/**
 * Flatten the per-face captures into the engine's URFDLB order.
 *
 * Returns an empty array rather than throwing if a face is missing, so callers
 * that run before capture is finished degrade quietly.
 */
function orderedSamples(captured: Partial<Record<Face, Rgb[]>>): Rgb[] {
  const ordered: Rgb[] = []
  for (const face of FACES) {
    const faceSamples = captured[face]
    if (!faceSamples) return []
    ordered.push(...faceSamples)
  }
  return ordered
}

/**
 * Step through a solution with the camera pointed at the real cube.
 *
 * Uses the beginner solver rather than the two-phase one: following twenty
 * machine-chosen moves through a viewfinder is miserable, because you cannot
 * see any progress and a single mistake is unrecoverable. Layer by layer, you
 * can watch the cube coming together and check your work as you go.
 */
function CameraGuide({
  state,
  samples,
  facelets,
  onClose,
}: {
  state: CubeState
  samples: Rgb[]
  facelets: Colour[]
  onClose: () => void
}) {
  const solution = useMemo(() => {
    try {
      return solveBeginner(state).flatMap((step) => [...step.moves])
    } catch {
      return null
    }
  }, [state])

  const recogniser = useMemo(() => {
    if (samples.length !== 54 || facelets.length !== 54) return null
    return new FaceRecogniser(samples, facelets)
  }, [samples, facelets])

  const [cursor, setCursor] = useState(0)

  if (!solution || !recogniser) {
    return (
      <div className="notice bad">
        Could not set up camera guidance for this cube.{' '}
        <button className="ghost" onClick={onClose}>
          Back
        </button>
      </div>
    )
  }

  const move = cursor < solution.length ? solution[cursor] : null

  return (
    <div className="stack">
      <div className="card">
        <div className="spread">
          <h2 style={{ margin: 0, fontSize: 16 }}>Camera guidance</h2>
          <span className="pill tabular">
            {Math.min(cursor + 1, solution.length)} / {solution.length}
          </span>
        </div>
      </div>
      <GuideOverlay
        move={move}
        recogniser={recogniser}
        onTurnMade={() => setCursor((c) => Math.min(c + 1, solution.length))}
        onClose={onClose}
      />
    </div>
  )
}

/** The 3x3 alignment overlay drawn on top of the video. */
function AlignmentGrid() {
  const percent = REGION.size * 100
  return (
    <div
      aria-hidden
      style={{
        position: 'absolute',
        inset: 0,
        display: 'grid',
        placeItems: 'center',
        pointerEvents: 'none',
      }}
    >
      <div
        style={{
          width: `min(${percent}%, ${percent}vh)`,
          aspectRatio: '1',
          display: 'grid',
          gridTemplateColumns: 'repeat(3, 1fr)',
          gridTemplateRows: 'repeat(3, 1fr)',
          gap: 2,
          padding: 2,
          borderRadius: 8,
          boxShadow: '0 0 0 2px rgba(255,255,255,0.85), 0 0 0 9999px rgba(0,0,0,0.42)',
        }}
      >
        {Array.from({ length: 9 }, (_, cell) => (
          <div
            key={cell}
            style={{
              border: '1px dashed rgba(255,255,255,0.55)',
              borderRadius: 3,
              // A dot marking the patch that actually gets sampled, so the user
              // can see the scanner is reading the middle of each sticker.
              display: 'grid',
              placeItems: 'center',
            }}
          >
            <span
              style={{
                width: '34%',
                aspectRatio: '1',
                borderRadius: '50%',
                background: 'rgba(255,255,255,0.22)',
                outline: '1px solid rgba(255,255,255,0.5)',
              }}
            />
          </div>
        ))}
      </div>
    </div>
  )
}

/** Thumbnails of the faces captured so far, as reassurance and a sanity check. */
function CapturedSoFar({ captured }: { captured: Partial<Record<Face, Rgb[]>> }) {
  const done = CAPTURE_STEPS.filter((s) => captured[s.face])
  if (done.length === 0) return null

  return (
    <div className="card">
      <p className="small faint" style={{ marginBottom: 10 }}>
        Captured so far — check each one looks like the face you meant.
      </p>
      <div className="row" style={{ gap: 14 }}>
        {done.map((s) => {
          const samples = captured[s.face]!
          const centre = samples[4]
          return (
            <div key={s.face} style={{ textAlign: 'center' }}>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(3, 12px)',
                  gap: 1,
                  marginBottom: 5,
                }}
              >
                {samples.map((rgb, index) => (
                  <span
                    key={index}
                    style={{
                      width: 12,
                      height: 12,
                      borderRadius: 2,
                      background: `rgb(${Math.round(rgb.r)},${Math.round(rgb.g)},${Math.round(rgb.b)})`,
                    }}
                  />
                ))}
              </div>
              <span className="tiny faint">
                {s.title}
                <br />
                <span style={{ opacity: 0.7 }}>
                  {nearestName(centre)}
                </span>
              </span>
            </div>
          )
        })}
      </div>
    </div>
  )
}

/**
 * A rough colour name for a captured centre, purely so the user can tell at a
 * glance that they photographed the face they thought they did. Deliberately
 * crude — the real classification happens globally, later, and this must not be
 * mistaken for it.
 */
function nearestName(rgb: Rgb): string {
  const { r, g, b } = rgb
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  if (max - min < 34) return DEFAULT_COLOUR_NAMES.D
  if (r === max && g > b * 1.35) return g > r * 0.78 ? DEFAULT_COLOUR_NAMES.U : DEFAULT_COLOUR_NAMES.R
  if (r === max) return DEFAULT_COLOUR_NAMES.L
  if (g === max) return DEFAULT_COLOUR_NAMES.F
  return DEFAULT_COLOUR_NAMES.B
}
