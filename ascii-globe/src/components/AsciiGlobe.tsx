import { useEffect, useRef } from 'react'
import vertexSource from '../shaders/vertex.glsl?raw'
import fragmentSource from '../shaders/fragment.glsl?raw'

type AsciiGlobeProps = {
  width?: number
  height?: number
}

function compileShader(gl: WebGL2RenderingContext, type: GLenum, source: string): WebGLShader {
  const shader = gl.createShader(type)
  if (!shader) throw new Error('Could not create shader')
  gl.shaderSource(shader, source)
  gl.compileShader(shader)
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(shader)
    gl.deleteShader(shader)
    throw new Error(`Shader compile error:\n${log}`)
  }
  return shader
}

function createProgram(gl: WebGL2RenderingContext, vsSource: string, fsSource: string): WebGLProgram {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vsSource)
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSource)
  const program = gl.createProgram()
  gl.attachShader(program, vs)
  gl.attachShader(program, fs)
  gl.linkProgram(program)
  // Once linked, the program keeps its own copy, so the shader objects can go.
  gl.deleteShader(vs)
  gl.deleteShader(fs)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const log = gl.getProgramInfoLog(program)
    gl.deleteProgram(program)
    throw new Error(`Program link error:\n${log}`)
  }
  return program
}

export function AsciiGlobe({ width = 600, height = 600 }: AsciiGlobeProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const gl = canvas.getContext('webgl2')
    if (!gl) {
      console.error('WebGL2 not supported in this browser')
      return
    }

    const program = createProgram(gl, vertexSource, fragmentSource)

    gl.viewport(0, 0, canvas.width, canvas.height)
    gl.clearColor(0.05, 0.1, 0.2, 1.0)
    gl.clear(gl.COLOR_BUFFER_BIT)

    gl.useProgram(program)
    gl.drawArrays(gl.TRIANGLES, 0, 6) // run the vertex shader 6 times -> 2 triangles

    return () => gl.deleteProgram(program)
  }, [width, height])

  return <canvas ref={canvasRef} width={width} height={height} />
}
