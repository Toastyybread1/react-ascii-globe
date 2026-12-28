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
  'u_earth',
  'u_hasEarth',
  'u_earthLod',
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
  /** Replace the glyph atlas texture with a freshly drawn canvas. */
  setAtlas(canvas: HTMLCanvasElement): void
  dispose(): void
}

const EARTH_UNIT = 0
const ATLAS_UNIT = 1

/**
 * Create everything the globe needs on the GPU: the shader program, an (empty) VAO,
 * the Earth texture (loaded async) and the glyph atlas texture.
 */
export function createGlResources(gl: WebGL2RenderingContext, earthUrl: string): GlResources {
  const program = createProgram(gl, vertexSource, fragmentSource)
  const uniforms = getUniformLocations(gl, program, UNIFORMS)

  // Our vertex shader makes its corners from gl_VertexID, so the VAO has no attributes.
  // Binding one anyway is good WebGL2 hygiene.
  const vao = gl.createVertexArray()

  const earthTexture = gl.createTexture()
  const atlasTexture = gl.createTexture()

  // Tell each sampler uniform which texture unit to read from. Only needs doing once.
  gl.useProgram(program)
  gl.uniform1i(uniforms.u_earth, EARTH_UNIT)
  gl.uniform1i(uniforms.u_atlas, ATLAS_UNIT)

  // Atlas sampling: smooth, no wrapping (tiles at the edges must not wrap around).
  gl.activeTexture(gl.TEXTURE0 + ATLAS_UNIT)
  gl.bindTexture(gl.TEXTURE_2D, atlasTexture)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)

  // Earth: wrap horizontally (longitude loops around), clamp vertically (poles).
  gl.activeTexture(gl.TEXTURE0 + EARTH_UNIT)
  gl.bindTexture(gl.TEXTURE_2D, earthTexture)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  // 1×1 placeholder until the image arrives (the shader uses procedural land meanwhile).
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]))

  let disposed = false
  let earthWidth = 0

  const image = new Image()
  image.onload = () => {
    if (disposed) return // component unmounted while the image was downloading
    gl.activeTexture(gl.TEXTURE0 + EARTH_UNIT)
    gl.bindTexture(gl.TEXTURE_2D, earthTexture)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image)
    gl.generateMipmap(gl.TEXTURE_2D)
    earthWidth = image.naturalWidth
  }
  image.onerror = () => {
    if (!disposed) console.warn(`AsciiGlobe: could not load ${earthUrl}; using procedural continents`)
  }
  image.src = earthUrl

  return {
    program,
    vao,
    uniforms,
    earthWidth: () => earthWidth,
    setAtlas(canvas) {
      gl.activeTexture(gl.TEXTURE0 + ATLAS_UNIT)
      gl.bindTexture(gl.TEXTURE_2D, atlasTexture)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas)
      gl.generateMipmap(gl.TEXTURE_2D)
    },
    dispose() {
      disposed = true
      image.onload = null
      image.onerror = null
      gl.deleteTexture(earthTexture)
      gl.deleteTexture(atlasTexture)
      gl.deleteVertexArray(vao)
      gl.deleteProgram(program)
    },
  }
}
