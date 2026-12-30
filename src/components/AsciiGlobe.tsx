import { useEffect, useRef } from 'react'
import { createGlResources, type GlResources } from '../lib/create-gl-resources'
import { observeDevicePixelSize } from '../lib/device-pixel-size'
import { createDragRotate } from '../lib/drag-rotate'
import { CHAR_ASPECT, drawGlyphAtlas, glyphCount } from '../lib/glyph-atlas'
import {
  DEFAULT_EARTH_URL,
  DEFAULT_LIGHTS_URL,
  DEFAULT_PROPS,
  parseCssColor,
  resolveProps,
  type AsciiGlobeProps,
  type ResolvedGlobeProps,
} from '../lib/globe-props'

const GLOBE_RADIUS = 0.9 // fraction of half the shorter canvas side
const DEG = Math.PI / 180

export function AsciiGlobe(props: AsciiGlobeProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  // The render loop reads props from here every frame, so changing them never rebuilds WebGL.
  // The image URLs are the exception: a new one re-runs the setup effect below.
  const propsRef = useRef<ResolvedGlobeProps>(resolveProps(props))
  const earthUrl = props.earthUrl || DEFAULT_EARTH_URL
  const lightsUrl = props.lightsUrl || DEFAULT_LIGHTS_URL

  useEffect(() => {
    propsRef.current = resolveProps(props)
  })

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false })
    if (!gl) {
      console.error('AsciiGlobe: WebGL2 is not supported in this browser')
      return
    }

    let res: GlResources
    try {
      res = createGlResources(gl, { earth: earthUrl, lights: lightsUrl })
    } catch (err) {
      console.error(err)
      return
    }

    const stopResize = observeDevicePixelSize(canvas, (w, h) => {
      canvas.width = w
      canvas.height = h
    })
    const drag = createDragRotate(canvas, () => propsRef.current.draggable)

    let atlasChars = ''
    let glyphs = 1
    let frame = 0
    let lastTime = 0
    let elapsed = 0 // seconds of animation (doesn't advance while paused)

    const render = (now: number) => {
      frame = requestAnimationFrame(render)
      const dt = Math.min((now - lastTime) / 1000, 0.1) // cap big gaps (e.g. after a hiccup)
      lastTime = now
      elapsed += dt
      const p = propsRef.current

      // Rebuild only the atlas texture when the characters change.
      if (p.chars !== atlasChars) {
        res.setAtlas(drawGlyphAtlas(p.chars))
        atlasChars = p.chars
        glyphs = glyphCount(p.chars)
      }

      const { yaw, pitch } = drag.update(dt, p.speed)

      const w = canvas.width
      const h = canvas.height
      const cellW = w / p.numCols
      const cellH = cellW / CHAR_ASPECT
      const rows = Math.ceil(h / cellH)
      const offsetY = (h - rows * cellH) / 2

      // Pick an Earth mipmap level so roughly one texel lands in each character cell.
      const earthWidth = res.earthWidth()
      const globeCellsAcross = (GLOBE_RADIUS * Math.min(w, h)) / cellW
      const texelsPerCell = (earthWidth * 0.5) / Math.max(1, globeCellsAcross)
      const earthLod = Math.log2(Math.max(1, texelsPerCell))

      const u = res.uniforms
      gl.viewport(0, 0, w, h)
      gl.useProgram(res.program)
      gl.bindVertexArray(res.vao)
      gl.uniform2f(u.u_resolution, w, h)
      gl.uniform2f(u.u_cellSize, cellW, cellH)
      gl.uniform2f(u.u_gridOffset, 0, offsetY)
      gl.uniform1f(u.u_globeRadius, GLOBE_RADIUS)
      gl.uniform1f(u.u_yaw, yaw)
      gl.uniform1f(u.u_pitch, pitch)
      gl.uniform1f(u.u_tilt, p.tilt * DEG)
      gl.uniform1i(u.u_hasEarth, earthWidth > 0 ? 1 : 0)
      gl.uniform1f(u.u_earthLod, earthLod)
      gl.uniform1f(u.u_time, elapsed)
      gl.uniform1i(u.u_hasLights, res.hasLights() ? 1 : 0)
      gl.uniform1f(u.u_cityGlow, p.cityLights ? 1 : 0)
      gl.uniform3fv(u.u_cityColor, parseCssColor(p.cityColor, [1, 0.71, 0.28]))
      gl.uniform1f(u.u_glyphCount, glyphs)
      gl.uniform3fv(u.u_color, parseCssColor(p.color, [1, 1, 1]))
      gl.uniform3fv(u.u_bgColor, parseCssColor(p.bgColor, [0, 0, 0]))
      gl.drawArrays(gl.TRIANGLES, 0, 6)
    }

    const start = () => {
      if (frame) return
      lastTime = performance.now()
      frame = requestAnimationFrame(render)
    }
    const stop = () => {
      cancelAnimationFrame(frame)
      frame = 0
    }
    const onVisibility = () => (document.hidden ? stop() : start())

    document.addEventListener('visibilitychange', onVisibility)
    if (!document.hidden) start()

    return () => {
      stop()
      document.removeEventListener('visibilitychange', onVisibility)
      stopResize()
      drag.dispose()
      res.dispose()
    }
  }, [earthUrl, lightsUrl])

  const draggable = props.draggable ?? DEFAULT_PROPS.draggable
  return (
    <div
      className={props.className}
      style={{
        position: 'relative',
        width: '100%',
        height: '100%',
        background: props.bgColor ?? DEFAULT_PROPS.bgColor,
      }}
    >
      <canvas
        ref={canvasRef}
        style={{
          display: 'block',
          width: '100%',
          height: '100%',
          // Stop touch-drags from scrolling the page while spinning the globe.
          touchAction: draggable ? 'none' : 'auto',
          cursor: draggable ? 'grab' : 'default',
        }}
      />
    </div>
  )
}
