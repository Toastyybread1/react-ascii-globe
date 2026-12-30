export type AsciiGlobeProps = {
  /** Number of character columns across the canvas. Default 120. */
  numCols?: number
  /** Auto-rotation speed in radians per second. Negative spins the other way. Default 0.2. */
  speed?: number
  /** Characters ordered dark → bright. The first is used for the darkest areas. */
  chars?: string
  /** Character color (any CSS color). Default white. */
  color?: string
  /** Background color (any CSS color). Default black. */
  bgColor?: string
  /** Axial tilt in degrees. Default 23.5. */
  tilt?: number
  /** Drag to spin the globe; it eases back to auto-rotation on release. Default true. */
  draggable?: boolean
  /** Show glowing city lights on the night side. Default true. */
  cityLights?: boolean
  /** Color of the city glow (any CSS color). Default warm amber. */
  cityColor?: string
  /** Equirectangular (2:1) map image to wrap around the globe. Default: Earth, loaded from a CDN. */
  earthUrl?: string
  /** Matching map of city lights for the night side. Default: Earth's, loaded from a CDN. */
  lightsUrl?: string
  className?: string
}

export type ResolvedGlobeProps = Required<Omit<AsciiGlobeProps, 'className' | 'earthUrl' | 'lightsUrl'>>

// Filled in by `define` in vite.config.ts.
declare const __PKG_VERSION__: string

// jsDelivr serves the files of every public npm package, so the globe works with no setup.
const CDN = `https://cdn.jsdelivr.net/npm/react-ascii-globe@${__PKG_VERSION__}/public`
export const DEFAULT_EARTH_URL = `${CDN}/earth.jpg`
export const DEFAULT_LIGHTS_URL = `${CDN}/earth-lights.png`

export const DEFAULT_PROPS: ResolvedGlobeProps = {
  numCols: 120,
  speed: 0.2,
  chars: ' .:-=+*#%@',
  color: '#ffffff',
  bgColor: '#000000',
  tilt: 23.5,
  draggable: true,
  cityLights: true,
  cityColor: '#ffb547',
}

export const LIMITS = {
  numCols: [10, 400],
  speed: [-10, 10],
  tilt: [-90, 90],
  maxChars: 128,
} as const

const clamp = (v: number, [lo, hi]: readonly [number, number]) => Math.min(hi, Math.max(lo, v))

const finiteOr = (v: number | undefined, fallback: number) =>
  typeof v === 'number' && Number.isFinite(v) ? v : fallback

/** Fill in defaults and clamp everything into a range the renderer can handle. */
export function resolveProps(p: AsciiGlobeProps): ResolvedGlobeProps {
  let chars = Array.from(p.chars ?? '').slice(0, LIMITS.maxChars).join('')
  if (chars.length === 0) chars = DEFAULT_PROPS.chars
  return {
    numCols: Math.round(clamp(finiteOr(p.numCols, DEFAULT_PROPS.numCols), LIMITS.numCols)),
    speed: clamp(finiteOr(p.speed, DEFAULT_PROPS.speed), LIMITS.speed),
    chars,
    color: p.color || DEFAULT_PROPS.color,
    bgColor: p.bgColor || DEFAULT_PROPS.bgColor,
    tilt: clamp(finiteOr(p.tilt, DEFAULT_PROPS.tilt), LIMITS.tilt),
    draggable: p.draggable ?? DEFAULT_PROPS.draggable,
    cityLights: p.cityLights ?? DEFAULT_PROPS.cityLights,
    cityColor: p.cityColor || DEFAULT_PROPS.cityColor,
  }
}

export type RGB = [number, number, number]

let colorCtx: CanvasRenderingContext2D | null = null
const colorCache = new Map<string, RGB>()

/**
 * Turn any CSS color string ("red", "#0f0", "rgb(…)", "hsl(…)") into [r, g, b] in 0..1.
 * Trick: let a 1×1 canvas parse it, paint a pixel, and read the pixel back.
 */
export function parseCssColor(css: string, fallback: RGB): RGB {
  const cached = colorCache.get(css)
  if (cached) return cached

  colorCtx ??= document.createElement('canvas').getContext('2d', { willReadFrequently: true })
  if (!colorCtx) return fallback

  const fb = `rgb(${fallback.map((c) => Math.round(c * 255)).join(',')})`
  colorCtx.fillStyle = fb // an invalid `css` is ignored, leaving the fallback in place
  colorCtx.fillStyle = css
  colorCtx.clearRect(0, 0, 1, 1)
  colorCtx.fillRect(0, 0, 1, 1)
  const [r, g, b] = colorCtx.getImageData(0, 0, 1, 1).data
  const rgb: RGB = [r / 255, g / 255, b / 255]

  if (colorCache.size > 64) colorCache.clear()
  colorCache.set(css, rgb)
  return rgb
}
