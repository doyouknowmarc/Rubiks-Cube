/**
 * Colour maths for sticker recognition.
 *
 * Sticker classification is done in CIELAB rather than RGB or HSV for one
 * concrete reason: in Lab, *distance* corresponds roughly to how different two
 * colours look to a person. In RGB it does not — red and orange sit close
 * together while two barely distinguishable greens can be far apart — so a
 * nearest-colour rule in RGB gets exactly the cases wrong that matter here.
 *
 * The two hard pairs on a cube are red/orange and white/yellow, and they fail in
 * different ways:
 *
 *   - red vs orange differ mainly in hue, the angle between the a and b axes
 *   - white vs yellow differ mainly in b, with lightness nearly equal under
 *     warm light
 *
 * A plain hue threshold handles the first and fails the second. Lab distance
 * handles both, provided lightness is down-weighted — see LIGHTNESS_WEIGHT.
 */

export interface Rgb {
  readonly r: number
  readonly g: number
  readonly b: number
}

export interface Lab {
  readonly l: number
  readonly a: number
  readonly b: number
}

/**
 * How much lightness counts relative to hue when comparing two stickers.
 *
 * Lightness is the least trustworthy channel in a photograph of a cube: one
 * corner of a face catches the window, the opposite corner sits in shadow, and
 * the same sticker can differ by 30 L* across a single face. Hue survives that
 * far better. Weighting L* down to a third makes the classifier lean on the
 * channel that actually identifies the colour.
 *
 * It cannot go to zero: white and grey differ *only* in lightness, and a badly
 * exposed white sticker with a colour cast needs some L* signal to stay white.
 */
const LIGHTNESS_WEIGHT = 0.35

/** Undo the sRGB transfer curve to get linear light. */
function srgbToLinear(channel: number): number {
  const v = channel / 255
  return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)
}

/** sRGB to CIE XYZ, D65 white point. */
function rgbToXyz({ r, g, b }: Rgb): [number, number, number] {
  const lr = srgbToLinear(r)
  const lg = srgbToLinear(g)
  const lb = srgbToLinear(b)
  return [
    lr * 0.4124564 + lg * 0.3575761 + lb * 0.1804375,
    lr * 0.2126729 + lg * 0.7151522 + lb * 0.072175,
    lr * 0.0193339 + lg * 0.119192 + lb * 0.9503041,
  ]
}

// D65 reference white.
const WHITE_X = 0.95047
const WHITE_Y = 1.0
const WHITE_Z = 1.08883

function pivot(t: number): number {
  const epsilon = 216 / 24389
  const kappa = 24389 / 27
  return t > epsilon ? Math.cbrt(t) : (kappa * t + 16) / 116
}

export function rgbToLab(rgb: Rgb): Lab {
  const [x, y, z] = rgbToXyz(rgb)
  const fx = pivot(x / WHITE_X)
  const fy = pivot(y / WHITE_Y)
  const fz = pivot(z / WHITE_Z)
  return {
    l: 116 * fy - 16,
    a: 500 * (fx - fy),
    b: 200 * (fy - fz),
  }
}

/**
 * Perceptual distance between two colours, with lightness down-weighted.
 *
 * This is CIE76 (plain Euclidean in Lab) with the L* term scaled. CIE76 is the
 * crudest of the ΔE formulas, and that is fine here: we are not judging
 * near-identical print samples, we are separating six colours chosen precisely
 * because they look nothing like each other. The refinements in ΔE2000 buy
 * nothing at this separation and would obscure what the code is doing.
 */
export function colourDistance(x: Lab, y: Lab): number {
  const dl = (x.l - y.l) * LIGHTNESS_WEIGHT
  const da = x.a - y.a
  const db = x.b - y.b
  return Math.sqrt(dl * dl + da * da + db * db)
}

/** Chroma: how far from grey a colour is. Low chroma means white. */
export function chroma({ a, b }: Lab): number {
  return Math.sqrt(a * a + b * b)
}

/**
 * Scale a set of samples so their mean lightness matches a target.
 *
 * Each face is photographed separately, so the camera's auto-exposure may well
 * have chosen different settings for each one — which would make the same white
 * sticker land at L*=92 on one face and L*=78 on another, and then compete for
 * cluster membership against the *yellow* stickers of the brighter face.
 * Normalising each face against its own mean removes that entirely.
 */
export function normaliseLightness(samples: readonly Lab[], target = 70): Lab[] {
  if (samples.length === 0) return []
  const mean = samples.reduce((total, s) => total + s.l, 0) / samples.length
  if (mean <= 1) return [...samples]
  const scale = target / mean
  return samples.map((s) => ({ ...s, l: Math.min(100, s.l * scale) }))
}

/** Hex string for a colour, for debugging and for painting swatches. */
export function rgbToHex({ r, g, b }: Rgb): string {
  const part = (v: number) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')
  return `#${part(r)}${part(g)}${part(b)}`
}

/**
 * The median of a set of pixels, channel by channel.
 *
 * The median rather than the mean, because a sticker patch is not a clean block
 * of colour: it can contain a specular highlight from a ceiling light (pushing
 * the mean toward white) and a sliver of the black plastic between stickers
 * (pulling it toward black). Both are outliers, and the median simply ignores
 * them where the mean would be dragged off by either.
 */
export function medianRgb(pixels: readonly Rgb[]): Rgb {
  if (pixels.length === 0) return { r: 0, g: 0, b: 0 }
  const pick = (channel: (p: Rgb) => number) => {
    const values = pixels.map(channel).sort((a, b) => a - b)
    const mid = values.length >> 1
    return values.length % 2 ? values[mid] : (values[mid - 1] + values[mid]) / 2
  }
  return { r: pick((p) => p.r), g: pick((p) => p.g), b: pick((p) => p.b) }
}
