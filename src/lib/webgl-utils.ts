/** Compile one GLSL shader. Throws with the driver's error log if it fails. */
export function compileShader(
  gl: WebGL2RenderingContext,
  type: GLenum,
  source: string,
): WebGLShader {
  const shader = gl.createShader(type)
  if (!shader) throw new Error('Could not create shader')
  gl.shaderSource(shader, source)
  gl.compileShader(shader)
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(shader)
    gl.deleteShader(shader)
    const kind = type === gl.VERTEX_SHADER ? 'vertex' : 'fragment'
    throw new Error(`${kind} shader compile error:\n${log}`)
  }
  return shader
}

/** Compile + link a vertex/fragment pair into a program. */
export function createProgram(
  gl: WebGL2RenderingContext,
  vertexSource: string,
  fragmentSource: string,
): WebGLProgram {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vertexSource)
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fragmentSource)
  const program = gl.createProgram()
  gl.attachShader(program, vs)
  gl.attachShader(program, fs)
  gl.linkProgram(program)
  // The linked program keeps its own copy, so the shader objects can go.
  gl.deleteShader(vs)
  gl.deleteShader(fs)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const log = gl.getProgramInfoLog(program)
    gl.deleteProgram(program)
    throw new Error(`Program link error:\n${log}`)
  }
  return program
}

/** Look up several uniform locations at once, keyed by name. */
export function getUniformLocations<const N extends readonly string[]>(
  gl: WebGL2RenderingContext,
  program: WebGLProgram,
  names: N,
): Record<N[number], WebGLUniformLocation | null> {
  const out = {} as Record<N[number], WebGLUniformLocation | null>
  for (const name of names) {
    out[name as N[number]] = gl.getUniformLocation(program, name)
  }
  return out
}
