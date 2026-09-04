/**
 * The 3D cube, with animated face turns and per-piece highlighting.
 *
 * One design decision shapes this whole file: **the cubie meshes never move.**
 *
 * The obvious approach is to move meshes around as the cube turns, tracking
 * which mesh is where. That means maintaining a second, parallel model of the
 * cube in scene-graph form, and keeping it in sync with the real one — two
 * sources of truth that will eventually disagree.
 *
 * Instead, all 26 cubies stay bolted to their coordinates forever and only their
 * sticker *colours* change, read straight off the cube state. To animate a
 * turn, the affected slice is temporarily parented to a pivot which rotates;
 * when it finishes, the pivot resets to zero and the colours are re-read from
 * the new state. The final frame of the animation and the first frame of the new
 * state are identical, so the swap is invisible — and there is only ever one
 * model of the cube.
 */

import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'

import { DEFAULT_SCHEME } from '../cube/constants'
import { toFacelets } from '../cube/facelets'
import { type CubeState, type Face, type Move, type PieceRef } from '../cube/types'
import {
  FACE_AXIS,
  STICKER_FACES,
  cubieCoordinates,
  faceletIndex,
  pieceAt,
  visualQuarterTurns,
} from './cubeGeometry'

/** Key for a piece reference, matching the format used by `highlight`. */
export const pieceKey = (ref: PieceRef): string => `${ref.kind}:${ref.piece}`

export type CubeViewPreset = 'top' | 'side' | 'bottom'

export interface CubeViewProps {
  readonly state: CubeState
  /**
   * Pieces to keep vivid. Everything else fades back, which is how the app and
   * the teaching site show "these are the pieces this algorithm touches".
   * Omit to show the whole cube at full strength.
   */
  readonly highlight?: ReadonlySet<string>
  /** A turn to play. On completion `onMoveComplete` fires. */
  readonly animatingMove?: Move | null
  readonly onMoveComplete?: () => void
  /** Milliseconds per quarter turn. */
  readonly turnDuration?: number
  /** Allow dragging to orbit. */
  readonly interactive?: boolean
  /** Teaching camera: look toward the face or layer the current lesson uses. */
  readonly view?: CubeViewPreset
  readonly className?: string
  readonly colourScheme?: Record<Face, string>
}

const CUBIE_SIZE = 0.94
const STICKER_SIZE = 0.82
const STICKER_LIFT = 0.481

export function CubeView({
  state,
  highlight,
  animatingMove = null,
  onMoveComplete,
  turnDuration = 320,
  interactive = true,
  view = 'top',
  className,
  colourScheme = DEFAULT_SCHEME,
}: CubeViewProps) {
  const mountRef = useRef<HTMLDivElement | null>(null)
  const sceneRef = useRef<SceneHandle | null>(null)
  const [ready, setReady] = useState(false)

  // Stable identity so the effect below does not re-run on every render.
  const onCompleteRef = useRef(onMoveComplete)
  onCompleteRef.current = onMoveComplete

  useEffect(() => {
    const mount = mountRef.current
    if (!mount) return
    const handle = createScene(mount, interactive, view)
    sceneRef.current = handle
    setReady(true)
    return () => {
      handle.dispose()
      sceneRef.current = null
      setReady(false)
    }
  }, [interactive, view])

  const facelets = useMemo(() => toFacelets(state), [state])

  // Repaint whenever the state, the highlighting or the palette changes.
  useEffect(() => {
    if (!ready) return
    sceneRef.current?.paint(facelets, highlight, colourScheme)
  }, [ready, facelets, highlight, colourScheme])

  // Play a turn when asked.
  useEffect(() => {
    if (!ready || !animatingMove) return
    const handle = sceneRef.current
    if (!handle) return
    handle.playMove(animatingMove, turnDuration, () => onCompleteRef.current?.())
  }, [ready, animatingMove, turnDuration])

  return <div ref={mountRef} className={className} style={{ width: '100%', height: '100%' }} />
}

// ---------------------------------------------------------------------------
// Imperative three.js layer
// ---------------------------------------------------------------------------

interface Sticker {
  readonly face: Face
  readonly faceletIndex: number
  readonly mesh: THREE.Mesh
  readonly material: THREE.MeshPhysicalMaterial
}

interface Cubie {
  readonly coord: readonly [number, number, number]
  readonly group: THREE.Group
  readonly stickers: Sticker[]
  readonly pieceKey: string | null
}

interface SceneHandle {
  paint(
    facelets: readonly Face[],
    highlight: ReadonlySet<string> | undefined,
    scheme: Record<Face, string>,
  ): void
  playMove(move: Move, duration: number, onDone: () => void): void
  dispose(): void
}

function createScene(mount: HTMLElement, interactive: boolean, view: CubeViewPreset): SceneHandle {
  const scene = new THREE.Scene()

  const FIELD_OF_VIEW = 38
  const camera = new THREE.PerspectiveCamera(FIELD_OF_VIEW, 1, 0.1, 100)
  /**
   * Radius of a sphere enclosing the cube, with a little margin. The cube spans
   * 3 units, so its corner-to-centre distance is sqrt(3)*1.5 = 2.6; 2.95 leaves
   * room for the sticker lift and a comfortable border.
   */
  const BOUNDING_RADIUS = 2.95
  let cameraDistance = 8

  // Each lesson starts pointed at the face the learner is meant to inspect.
  // Dragging still works from there, but moving to a new lesson restores the
  // useful teaching angle instead of carrying an accidental old orbit across.
  const startingPitch: Record<CubeViewPreset, number> = {
    top: Math.PI / 4.4,
    side: Math.PI / 14,
    bottom: -Math.PI / 5.2,
  }
  let yaw = Math.PI / 5
  let pitch = startingPitch[view]

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.NeutralToneMapping
  renderer.toneMappingExposure = 1
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  renderer.setClearColor(0x000000, 0)
  mount.appendChild(renderer.domElement)
  renderer.domElement.style.display = 'block'
  renderer.domElement.style.touchAction = 'none'
  renderer.domElement.style.cursor = interactive ? 'grab' : 'default'
  // The canvas must be laid out by CSS, not by its width/height attributes.
  // `setSize(w, h, false)` below deliberately leaves the style alone so three.js
  // cannot fight these rules; without them the element lays out at
  // devicePixelRatio times its intended size and the cube renders cropped.
  renderer.domElement.style.width = '100%'
  renderer.domElement.style.height = '100%'

  // A small procedural studio gives the physical materials something soft and
  // bright to reflect without downloading an HDR image. The broad highlights
  // are what make the plastic and lacquered stickers read as glossy.
  const pmremGenerator = new THREE.PMREMGenerator(renderer)
  const roomEnvironment = new RoomEnvironment()
  const environmentTarget = pmremGenerator.fromScene(roomEnvironment, 0.03)
  scene.environment = environmentTarget.texture
  roomEnvironment.dispose()
  pmremGenerator.dispose()

  const hemisphere = new THREE.HemisphereLight(0xfff8ed, 0x40506a, 0.7)
  scene.add(hemisphere)

  const key = new THREE.DirectionalLight(0xfff7e8, 1.8)
  key.position.set(4.5, 7, 5.5)
  key.castShadow = true
  key.shadow.mapSize.set(1024, 1024)
  key.shadow.camera.near = 0.5
  key.shadow.camera.far = 20
  key.shadow.camera.left = -5
  key.shadow.camera.right = 5
  key.shadow.camera.top = 5
  key.shadow.camera.bottom = -5
  key.shadow.bias = -0.0008
  scene.add(key)

  const fill = new THREE.DirectionalLight(0xc9dcff, 0.65)
  fill.position.set(-5, 1.5, 3)
  scene.add(fill)

  const rim = new THREE.DirectionalLight(0xffffff, 1.1)
  rim.position.set(-2.5, 5, -5)
  scene.add(rim)

  const cubeRoot = new THREE.Group()
  scene.add(cubeRoot)

  // The pivot is reused for every turn: the slice gets parented to it, it
  // rotates, then everything is handed back and it resets.
  const pivot = new THREE.Group()
  cubeRoot.add(pivot)

  const bodyGeometry = new RoundedBoxGeometry(CUBIE_SIZE, CUBIE_SIZE, CUBIE_SIZE, 3, 0.075)
  const bodyMaterial = new THREE.MeshPhysicalMaterial({
    color: 0x0b0c0f,
    metalness: 0.03,
    roughness: 0.22,
    clearcoat: 0.88,
    clearcoatRoughness: 0.14,
    envMapIntensity: 0.9,
  })
  const stickerGeometry = new THREE.PlaneGeometry(STICKER_SIZE, STICKER_SIZE)

  // A subtle floor shadow anchors the cube inside light cards while preserving
  // the transparent canvas background used throughout the site.
  const shadowGeometry = new THREE.PlaneGeometry(7, 7)
  const shadowMaterial = new THREE.ShadowMaterial({ color: 0x111111, opacity: 0.2 })
  const shadowPlane = new THREE.Mesh(shadowGeometry, shadowMaterial)
  shadowPlane.rotation.x = -Math.PI / 2
  shadowPlane.position.y = -1.62
  shadowPlane.receiveShadow = true
  // A floor seen from underneath would cover the white face in the first two
  // lessons, so the bottom teaching view deliberately floats the cube.
  shadowPlane.visible = view !== 'bottom'
  scene.add(shadowPlane)

  const cubies: Cubie[] = []

  for (const coord of cubieCoordinates()) {
    const [x, y, z] = coord
    const group = new THREE.Group()
    group.position.set(x, y, z)

    const body = new THREE.Mesh(bodyGeometry, bodyMaterial)
    body.castShadow = true
    body.receiveShadow = true
    group.add(body)

    const stickers: Sticker[] = []
    for (const { face, normal } of STICKER_FACES) {
      // Only faces flush with the outside of the cube carry a sticker.
      if (normal[0] * x + normal[1] * y + normal[2] * z !== 1) continue

      const material = new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        side: THREE.DoubleSide,
        metalness: 0,
        roughness: 0.19,
        clearcoat: 1,
        clearcoatRoughness: 0.08,
        envMapIntensity: 0.85,
      })
      const mesh = new THREE.Mesh(stickerGeometry, material)
      mesh.position.set(
        normal[0] * STICKER_LIFT,
        normal[1] * STICKER_LIFT,
        normal[2] * STICKER_LIFT,
      )
      // Point the plane along its outward normal.
      mesh.lookAt(
        new THREE.Vector3(
          normal[0] * (STICKER_LIFT + 1),
          normal[1] * (STICKER_LIFT + 1),
          normal[2] * (STICKER_LIFT + 1),
        ),
      )
      group.add(mesh)
      stickers.push({ face, faceletIndex: faceletIndex(face, x, y, z), mesh, material })
    }

    const piece = pieceAt(x, y, z)
    cubies.push({
      coord,
      group,
      stickers,
      pieceKey:
        piece && piece.kind !== 'centre' ? `${piece.kind}:${piece.slot}` : null,
    })
    cubeRoot.add(group)
  }

  // --- sizing -------------------------------------------------------------

  function resize() {
    const width = mount.clientWidth || 1
    const height = mount.clientHeight || 1
    renderer.setSize(width, height, false)
    camera.aspect = width / height
    camera.updateProjectionMatrix()

    // Pull the camera back far enough that the cube fits in *both* dimensions.
    // The field of view is vertical, so in a container wider than it is tall the
    // vertical extent is the constraint; in a tall narrow one — a phone in
    // portrait — the horizontal extent binds instead, and forgetting that clips
    // the corners off.
    const halfFov = (FIELD_OF_VIEW * Math.PI) / 360
    const limiting = Math.min(1, camera.aspect)
    cameraDistance = BOUNDING_RADIUS / (Math.tan(halfFov) * limiting)

    render()
  }

  const observer = new ResizeObserver(resize)
  observer.observe(mount)

  function updateCamera() {
    camera.position.set(
      cameraDistance * Math.cos(pitch) * Math.sin(yaw),
      cameraDistance * Math.sin(pitch),
      cameraDistance * Math.cos(pitch) * Math.cos(yaw),
    )
    camera.lookAt(0, 0, 0)
  }

  function render() {
    updateCamera()
    renderer.render(scene, camera)
  }

  // --- drag to orbit ------------------------------------------------------

  let dragging = false
  let lastX = 0
  let lastY = 0

  function onPointerDown(event: PointerEvent) {
    if (!interactive) return
    dragging = true
    lastX = event.clientX
    lastY = event.clientY
    renderer.domElement.style.cursor = 'grabbing'
    renderer.domElement.setPointerCapture(event.pointerId)
  }
  function onPointerMove(event: PointerEvent) {
    if (!dragging) return
    yaw -= (event.clientX - lastX) * 0.01
    // Clamped short of the poles so the cube never flips upside down.
    pitch = Math.max(-1.35, Math.min(1.35, pitch + (event.clientY - lastY) * 0.01))
    lastX = event.clientX
    lastY = event.clientY
    render()
  }
  function onPointerUp(event: PointerEvent) {
    dragging = false
    renderer.domElement.style.cursor = interactive ? 'grab' : 'default'
    if (renderer.domElement.hasPointerCapture(event.pointerId)) {
      renderer.domElement.releasePointerCapture(event.pointerId)
    }
  }

  renderer.domElement.addEventListener('pointerdown', onPointerDown)
  renderer.domElement.addEventListener('pointermove', onPointerMove)
  renderer.domElement.addEventListener('pointerup', onPointerUp)
  renderer.domElement.addEventListener('pointercancel', onPointerUp)

  // --- painting -----------------------------------------------------------

  const dimmed = new THREE.Color(0x30343d)

  /**
   * How far a non-participating sticker fades toward grey.
   *
   * This is a balance rather than a preference. Fade too little and "these are
   * the pieces that move" does not read at all; fade too much and the cube stops
   * being a cube — you can no longer see the state you are trying to solve, which
   * on the solve page is the entire point of the picture. 0.55 keeps every
   * sticker's colour identifiable while still making the highlighted pieces jump
   * out.
   */
  const DIM_STRENGTH = 0.55

  function paint(
    facelets: readonly Face[],
    highlight: ReadonlySet<string> | undefined,
    scheme: Record<Face, string>,
  ) {
    for (const cubie of cubies) {
      // A centre is never "the piece an algorithm moved", so centres stay lit
      // whenever anything is highlighted — dimming them would just look broken.
      const isHighlighted =
        !highlight || cubie.pieceKey === null || highlight.has(cubie.pieceKey)

      for (const sticker of cubie.stickers) {
        const colour = facelets[sticker.faceletIndex]
        sticker.material.color.set(scheme[colour])
        if (!isHighlighted) {
          sticker.material.color.lerp(dimmed, DIM_STRENGTH)
        }
        // A trace of the sticker colour in the material's self-light keeps the
        // darker faces saturated while the clear coat carries the highlights.
        sticker.material.emissive.copy(sticker.material.color).multiplyScalar(0.012)
      }
    }
    render()
  }

  // --- animation ----------------------------------------------------------

  let animationFrame: number | null = null
  let safetyTimer: ReturnType<typeof setTimeout> | null = null

  /** Abandon any animation in flight, without reporting it as complete. */
  function cancelAnimation() {
    if (animationFrame !== null) {
      cancelAnimationFrame(animationFrame)
      animationFrame = null
    }
    if (safetyTimer !== null) {
      clearTimeout(safetyTimer)
      safetyTimer = null
    }
  }

  function playMove(move: Move, duration: number, onDone: () => void) {
    if (animationFrame !== null || safetyTimer !== null) {
      cancelAnimation()
      resetPivot()
    }

    const spec = FACE_AXIS[move.face]
    const axisVector = new THREE.Vector3(
      spec.axis === 'x' ? 1 : 0,
      spec.axis === 'y' ? 1 : 0,
      spec.axis === 'z' ? 1 : 0,
    )
    // Prime moves are stored as amount=3 by the engine, but animating 270° in
    // the positive direction is needlessly long and teaches the wrong gesture.
    // Draw the equivalent single 90° turn in the opposite direction instead.
    const targetAngle = spec.sign * visualQuarterTurns(move.amount) * (Math.PI / 2)

    // Hand the slice to the pivot. `attach` preserves world transforms, so
    // nothing jumps at the start of the turn.
    const moving = cubies.filter((cubie) => {
      const index = spec.axis === 'x' ? 0 : spec.axis === 'y' ? 1 : 2
      return cubie.coord[index] === spec.layer
    })
    for (const cubie of moving) pivot.attach(cubie.group)

    const startedAt = performance.now()
    const totalDuration = Math.max(60, duration * (move.amount === 2 ? 1.5 : 1))

    /** Land the turn and report it, exactly once however we got here. */
    let settled = false
    function finish() {
      if (settled) return
      settled = true
      cancelAnimation()
      resetPivot()
      onDone()
    }

    function step(now: number) {
      const t = Math.min(1, (now - startedAt) / totalDuration)
      // Ease in and out so the turn reads as a deliberate hand movement rather
      // than a linear machine sweep.
      const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2
      pivot.setRotationFromAxisAngle(axisVector, targetAngle * eased)
      render()

      if (t < 1) {
        animationFrame = requestAnimationFrame(step)
      } else {
        finish()
      }
    }
    animationFrame = requestAnimationFrame(step)

    /**
     * Safety net for when animation frames stop arriving.
     *
     * Browsers suspend requestAnimationFrame entirely in a background tab. So if
     * someone starts playing a 130-move solution and switches away to read
     * something, the turn in flight never completes, its completion callback
     * never fires, and the player is wedged forever — still showing "Pause", but
     * permanently stuck. Coming back to the tab does not recover it, because the
     * parent is waiting on a callback that will never arrive.
     *
     * Timers keep running when frames do not (throttled, but they fire), so this
     * snaps the turn to its finished position and reports it. The visible result
     * is that a backgrounded solve fast-forwards instead of hanging.
     */
    safetyTimer = setTimeout(finish, totalDuration + 250)
  }

  /** Return every cubie to the cube root and zero the pivot. */
  function resetPivot() {
    for (const cubie of [...pivot.children]) {
      if (cubie instanceof THREE.Group) cubeRoot.attach(cubie)
    }
    pivot.rotation.set(0, 0, 0)
    // The cubies are fixed furniture: snap them back to their exact coordinates
    // so that floating-point drift cannot accumulate over a long solve.
    for (const cubie of cubies) {
      cubie.group.position.set(...cubie.coord)
      cubie.group.rotation.set(0, 0, 0)
      cubie.group.updateMatrix()
    }
    // Deliberately do not render here. The canvas keeps showing the final
    // rotated frame until the parent applies the completed move and `paint`
    // draws the new state. Rendering the reset geometry first creates a single
    // old-state frame, which looks like the stickers blink during every turn.
  }

  resize()

  return {
    paint,
    playMove,
    dispose() {
      cancelAnimation()
      observer.disconnect()
      renderer.domElement.removeEventListener('pointerdown', onPointerDown)
      renderer.domElement.removeEventListener('pointermove', onPointerMove)
      renderer.domElement.removeEventListener('pointerup', onPointerUp)
      renderer.domElement.removeEventListener('pointercancel', onPointerUp)
      bodyGeometry.dispose()
      bodyMaterial.dispose()
      stickerGeometry.dispose()
      shadowGeometry.dispose()
      shadowMaterial.dispose()
      environmentTarget.dispose()
      for (const cubie of cubies) {
        for (const sticker of cubie.stickers) sticker.material.dispose()
      }
      renderer.dispose()
      if (renderer.domElement.parentNode === mount) {
        mount.removeChild(renderer.domElement)
      }
    },
  }
}
