/**
 * Live camera guidance: point the phone at the cube and be told what to turn.
 *
 * This is the "augmented reality" part, and it is worth being precise about what
 * it does and does not do, because the honest version is much simpler than the
 * impressive-sounding one.
 *
 * It does NOT track the cube in 3D. There is no pose estimation and no attempt to
 * weld arrows onto the physical object — that needs per-frame corner detection
 * and PnP, which a small textureless cube in moving fingers defeats.
 *
 * What it does instead: sample the centre sticker of whatever face is toward the
 * camera, look up which face that is (centres never move, so one colour names the
 * face), and draw a rotation arrow in screen space over the live video. If the
 * user is looking at the wrong face, tell them which way to turn the cube.
 *
 * The result reads as AR to the user, works in any lighting the scanner works in,
 * and cannot drift or lose tracking — because there is no tracking to lose.
 */

import { useCallback, useEffect, useRef, useState } from 'react'

import { DEFAULT_COLOUR_NAMES } from '../cube/constants'
import { formatMove, type Face, type Move } from '../cube'
import { CameraError, sampleFace, startCamera, stopCamera, type SampleRegion } from '../scan/camera'
import { type Rgb } from '../scan/colour'
import { FaceRecogniser, arrowDirection, describeHint, turnHint } from './faceDetect'

const REGION: SampleRegion = { x: 0.5, y: 0.5, size: 0.62 }

/** How often to sample a frame. */
const SAMPLE_INTERVAL_MS = 220

export interface GuideOverlayProps {
  /** The turn the user should make next, or null when the solve is finished. */
  readonly move: Move | null
  /** Learned during the scan, so colours match this cube under this light. */
  readonly recogniser: FaceRecogniser
  /** Fires when the user confirms they have made the turn. */
  readonly onTurnMade: () => void
  readonly onClose: () => void
}

export function GuideOverlay({ move, recogniser, onTurnMade, onClose }: GuideOverlayProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const streamRef = useRef<MediaStream | null>(null)

  const [visibleFace, setVisibleFace] = useState<Face | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    let timer: ReturnType<typeof setInterval> | null = null

    void (async () => {
      try {
        const stream = await startCamera()
        if (cancelled) {
          stopCamera(stream)
          return
        }
        streamRef.current = stream
        if (videoRef.current) {
          videoRef.current.srcObject = stream
          await videoRef.current.play()
        }

        // Poll rather than sample every frame: a colour lookup four times a
        // second is plenty to feel responsive, and doing it on every frame would
        // burn battery reading pixels back from the GPU for no benefit.
        timer = setInterval(() => {
          const video = videoRef.current
          const canvas = canvasRef.current
          if (!video || !canvas || video.videoWidth === 0) return
          try {
            const samples = sampleFace(video, REGION, canvas)
            const centre: Rgb = samples[4]
            setVisibleFace(recogniser.identify(centre).face)
          } catch {
            // A dropped frame is not worth surfacing; the next tick will do.
          }
        }, SAMPLE_INTERVAL_MS)
      } catch (caught) {
        if (!cancelled) {
          setError(
            caught instanceof CameraError || caught instanceof Error
              ? caught.message
              : 'The camera could not be started.',
          )
        }
      }
    })()

    return () => {
      cancelled = true
      if (timer) clearInterval(timer)
      stopCamera(streamRef.current)
      streamRef.current = null
    }
  }, [recogniser])

  const onTheRightFace = move !== null && visibleFace === move.face

  const instruction = useCallback((): string => {
    if (!move) return 'The cube is solved.'
    const colour = DEFAULT_COLOUR_NAMES[move.face]
    if (!visibleFace) return `Point the camera at the ${colour} face.`
    if (!onTheRightFace) {
      return describeHint(turnHint(visibleFace, move.face), colour)
    }
    const direction = arrowDirection(move.amount)
    return direction === 'half'
      ? `Turn this face half way round.`
      : `Turn this face a quarter turn ${direction}.`
  }, [move, visibleFace, onTheRightFace])

  return (
    <div className="stack">
      <div className="cube-stage" style={{ position: 'relative', maxHeight: '58dvh' }}>
        <video
          ref={videoRef}
          playsInline
          muted
          autoPlay
          style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
        />
        {move && onTheRightFace && <RotationArrow amount={move.amount} />}
        {move && !onTheRightFace && <AlignmentBox />}
      </div>

      <div className="card">
        <div className="spread" style={{ marginBottom: 8 }}>
          <span className="row" style={{ gap: 8 }}>
            {move && <span className="move-badge current">{formatMove(move)}</span>}
            <span className={`pill ${onTheRightFace ? 'good' : ''}`}>
              {visibleFace
                ? `seeing ${DEFAULT_COLOUR_NAMES[visibleFace]}`
                : 'looking for the cube'}
            </span>
          </span>
          <button className="ghost" onClick={onClose}>
            Close
          </button>
        </div>

        <p style={{ fontSize: 15, marginBottom: 12 }}>{instruction()}</p>

        <button className="primary" onClick={onTurnMade} disabled={!move}>
          Done — next turn
        </button>
      </div>

      {error && <div className="notice bad">{error}</div>}
      <canvas ref={canvasRef} className="hidden" />
    </div>
  )
}

/**
 * The rotation arrow, drawn in screen space over the face in view.
 *
 * Because the user is holding the target face toward the camera, screen-clockwise
 * and notation-clockwise coincide — so no coordinate conversion is needed. That
 * convenience is the whole reason this approach stays simple.
 */
function RotationArrow({ amount }: { amount: 1 | 2 | 3 }) {
  const anticlockwise = amount === 3
  const half = amount === 2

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
      <svg
        viewBox="0 0 100 100"
        style={{
          width: 'min(58%, 58vh)',
          transform: anticlockwise ? 'scaleX(-1)' : undefined,
          filter: 'drop-shadow(0 2px 6px rgba(0,0,0,0.75))',
        }}
      >
        <defs>
          <marker
            id="guide-arrowhead"
            markerWidth="5"
            markerHeight="5"
            refX="2.5"
            refY="2.5"
            orient="auto"
          >
            <path d="M0,0 L5,2.5 L0,5 Z" fill="#5b9cff" />
          </marker>
        </defs>
        {/* Three-quarter arc for a quarter turn; a fuller sweep for a half turn. */}
        <path
          d={
            half
              ? 'M 18 50 A 32 32 0 1 1 82 50'
              : 'M 22 66 A 32 32 0 1 1 78 66'
          }
          fill="none"
          stroke="#5b9cff"
          strokeWidth="7"
          strokeLinecap="round"
          markerEnd="url(#guide-arrowhead)"
        />
        {half && (
          <text
            x="50"
            y="58"
            textAnchor="middle"
            fontSize="18"
            fontWeight="700"
            fill="#5b9cff"
          >
            180°
          </text>
        )}
      </svg>
    </div>
  )
}

/** A plain square to help the user frame the cube while they reorient it. */
function AlignmentBox() {
  const percent = REGION.size * 100
  return (
    <div
      aria-hidden
      style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', pointerEvents: 'none' }}
    >
      <div
        style={{
          width: `min(${percent}%, ${percent}vh)`,
          aspectRatio: '1',
          borderRadius: 10,
          boxShadow: '0 0 0 2px rgba(255,255,255,0.6), 0 0 0 9999px rgba(0,0,0,0.34)',
        }}
      />
    </div>
  )
}
