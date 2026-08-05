/**
 * Camera access and frame sampling.
 *
 * The important detail for iPhone use: `getUserMedia` requires a **secure
 * context**. Over plain HTTP it is not merely blocked, it is undefined — the
 * whole `navigator.mediaDevices` object is missing, which produces a confusing
 * `undefined` error rather than a permission prompt. `localhost` counts as
 * secure, but the LAN address you need to open the app on a phone does not, so
 * on-device testing needs HTTPS. See the README.
 */

import { medianRgb, type Rgb } from './colour'

export class CameraError extends Error {
  readonly kind: 'unsupported' | 'insecure' | 'denied' | 'unavailable'

  constructor(kind: CameraError['kind'], message: string) {
    super(message)
    this.name = 'CameraError'
    this.kind = kind
  }
}

/** Start the rear camera and return the stream. */
export async function startCamera(): Promise<MediaStream> {
  if (!window.isSecureContext) {
    throw new CameraError(
      'insecure',
      'The camera needs a secure connection. Open this page over HTTPS (or on localhost).',
    )
  }
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new CameraError('unsupported', 'This browser does not offer camera access.')
  }

  try {
    return await navigator.mediaDevices.getUserMedia({
      video: {
        // `environment` asks for the rear camera. It is a hint, not a guarantee,
        // which is why it is not `exact` — on a device with only a front camera
        // an exact constraint would fail outright rather than fall back.
        facingMode: { ideal: 'environment' },
        width: { ideal: 1280 },
        height: { ideal: 720 },
      },
      audio: false,
    })
  } catch (error) {
    const name = error instanceof DOMException ? error.name : ''
    if (name === 'NotAllowedError' || name === 'SecurityError') {
      throw new CameraError(
        'denied',
        'Camera access was refused. Allow it in your browser settings and try again.',
      )
    }
    if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
      throw new CameraError('unavailable', 'No camera was found on this device.')
    }
    throw new CameraError(
      'unavailable',
      error instanceof Error ? error.message : 'The camera could not be started.',
    )
  }
}

export function stopCamera(stream: MediaStream | null): void {
  stream?.getTracks().forEach((track) => track.stop())
}

/** A square region of the video frame, in normalised 0-1 coordinates. */
export interface SampleRegion {
  readonly x: number
  readonly y: number
  readonly size: number
}

/**
 * The nine sticker colours of the face currently framed by `region`.
 *
 * Each cell is sampled over a patch covering the middle ~40% of the cell and
 * reduced by median. Both choices matter: sampling only the middle avoids the
 * black plastic at the sticker edges and tolerates the user being a few degrees
 * off square, and the median rather than the mean discards ceiling-light
 * highlights, which are otherwise the largest single source of error.
 */
export const PATCH_FRACTION = 0.4

export function sampleFace(
  source: HTMLVideoElement | HTMLCanvasElement,
  region: SampleRegion,
  canvas: HTMLCanvasElement,
): Rgb[] {
  const width = source instanceof HTMLVideoElement ? source.videoWidth : source.width
  const height = source instanceof HTMLVideoElement ? source.videoHeight : source.height
  if (width === 0 || height === 0) {
    throw new CameraError('unavailable', 'The camera has not produced a frame yet.')
  }

  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) throw new CameraError('unsupported', 'Could not read pixels from the video.')
  context.drawImage(source, 0, 0, width, height)

  // The region is expressed against the shorter edge so the overlay stays square
  // regardless of the video's aspect ratio.
  const shortEdge = Math.min(width, height)
  const boxSize = region.size * shortEdge
  const originX = region.x * width - boxSize / 2
  const originY = region.y * height - boxSize / 2
  const cellSize = boxSize / 3
  const patchSize = Math.max(2, Math.floor(cellSize * PATCH_FRACTION))

  const results: Rgb[] = []
  for (let row = 0; row < 3; row++) {
    for (let column = 0; column < 3; column++) {
      const centreX = originX + (column + 0.5) * cellSize
      const centreY = originY + (row + 0.5) * cellSize
      const left = Math.max(0, Math.min(width - patchSize, Math.round(centreX - patchSize / 2)))
      const top = Math.max(0, Math.min(height - patchSize, Math.round(centreY - patchSize / 2)))

      const data = context.getImageData(left, top, patchSize, patchSize).data
      const pixels: Rgb[] = []
      for (let i = 0; i < data.length; i += 4) {
        pixels.push({ r: data[i], g: data[i + 1], b: data[i + 2] })
      }
      results.push(medianRgb(pixels))
    }
  }
  return results
}
