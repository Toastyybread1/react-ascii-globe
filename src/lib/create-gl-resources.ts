import vertexSource from '../shaders/vertex.glsl'
import fragmentSource from '../shaders/fragment.glsl'
import { createProgram, getUniformLocations } from './webgl-utils'

const UNIFORMS = [
  'u_resolution',
  'u_cellSize',
  'u_gridOffset',
  'u_globeRadius',
  'u_yaw',
  'u_pitch',
  'u_tilt',
  'u_time',
  'u_earth',
  'u_hasEarth',
  'u_earthLod',
  'u_lights',
  'u_hasLights',
  'u_cityGlow',
  'u_cityColor',
  'u_atlas',
  'u_glyphCount',
  'u_color',
  'u_bgColor',
] as const

export type Uniforms = Record<(typeof UNIFORMS)[number], WebGLUniformLocation | null>

export type GlResources = {
  program: WebGLProgram
  vao: WebGLVertexArrayObject
  uniforms: Uniforms
  /** Width of the Earth texture in texels, or 0 while it is still loading / if it failed. */
  earthWidth(): number
  /** True once the city-lights texture has loaded. */
  hasLights(): boolean
  /** Replace the glyph atlas texture with a freshly drawn canvas. */
  setAtlas(canvas: HTMLCanvasElement): void
  dispose(): void
}

export type TextureUrls = { earth: string; lights: string }

const EARTH_UNIT = 0
const ATLAS_UNIT = 1
const LIGHTS_UNIT = 2

/**
 * Create a texture for an equirectangular map: wraps horizontally (longitude loops),
 * clamps vertically (poles), and loads the image in the background.
 */
function createMapTexture(
  gl: WebGL2RenderingContext,
  unit: number,
  url: string,
  isDisposed: () => boolean,
) {
  const texture = gl.createTexture()
  let width = 0

  gl.activeTexture(gl.TEXTURE0 + unit)
  gl.bindTexture(gl.TEXTURE_2D, texture)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  // 1×1 black placeholder until the image arrives.
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]))

  const image = new Image()
  image.onload = () => {
    if (isDisposed()) return // component unmounted while the image was downloading
    gl.activeTexture(gl.TEXTURE0 + unit)
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image)
    gl.generateMipmap(gl.TEXTURE_2D)
    width = image.naturalWidth
  }
  image.onerror = () => {
    if (!isDisposed()) console.warn(`AsciiGlobe: could not load ${url}`)
  }
  // WebGL refuses images from other domains unless they are requested with CORS.
  image.crossOrigin = 'anonymous'
  image.src = url

  return {
    width: () => width,
    dispose() {
      image.onload = null
      image.onerror = null
      gl.deleteTexture(texture)
    },
  }
}

/**
 * Create everything the globe needs on the GPU: the shader program, an (empty) VAO,
 * the Earth + city-lights textures (loaded async) and the glyph atlas texture.
 */
export function createGlResources(gl: WebGL2RenderingContext, urls: TextureUrls): GlResources {
  const program = createProgram(gl, vertexSource, fragmentSource)
  const uniforms = getUniformLocations(gl, program, UNIFORMS)

  // Our vertex shader makes its corners from gl_VertexID, so the VAO has no attributes.
  // Binding one anyway is good WebGL2 hygiene.
  const vao = gl.createVertexArray()

  // Tell each sampler uniform which texture unit to read from. Only needs doing once.
  gl.useProgram(program)
  gl.uniform1i(uniforms.u_earth, EARTH_UNIT)
  gl.uniform1i(uniforms.u_atlas, ATLAS_UNIT)
  gl.uniform1i(uniforms.u_lights, LIGHTS_UNIT)

  // Atlas sampling: smooth, no wrapping (tiles at the edges must not wrap around).
  const atlasTexture = gl.createTexture()
  gl.activeTexture(gl.TEXTURE0 + ATLAS_UNIT)
  gl.bindTexture(gl.TEXTURE_2D, atlasTexture)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)

  let disposed = false
  const isDisposed = () => disposed
  const earth = createMapTexture(gl, EARTH_UNIT, urls.earth, isDisposed)
  const lights = createMapTexture(gl, LIGHTS_UNIT, urls.lights, isDisposed)

  return {
    program,
    vao,
    uniforms,
    earthWidth: earth.width,
    hasLights: () => lights.width() > 0,
    setAtlas(canvas) {
      gl.activeTexture(gl.TEXTURE0 + ATLAS_UNIT)
      gl.bindTexture(gl.TEXTURE_2D, atlasTexture)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas)
      gl.generateMipmap(gl.TEXTURE_2D)
    },
    dispose() {
      disposed = true
      earth.dispose()
      lights.dispose()
      gl.deleteTexture(atlasTexture)
      gl.deleteVertexArray(vao)
      gl.deleteProgram(program)
    },
  }
}
