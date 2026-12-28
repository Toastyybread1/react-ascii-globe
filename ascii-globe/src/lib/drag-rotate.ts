export type DragRotator = {
  /** Advance by dt seconds. Returns the current spin (yaw) and up/down tilt (pitch), in radians. */
  update(dt: number, autoSpeed: number): { yaw: number; pitch: number }
  dispose(): void
}

const MAX_PITCH = 1.2 // ~70°, so you can't flip the globe upside down
const SPIN_EASE = 1.5 // how quickly spin velocity returns to auto speed (per second)
const PITCH_EASE = 2.0 // how quickly pitch returns to 0 (per second)

/**
 * Pointer-drag rotation with inertia. While dragging, the globe follows the pointer.
 * On release it keeps the fling velocity, then eases back to the auto-rotation speed
 * and its normal tilt.
 */
export function createDragRotate(el: HTMLElement, isEnabled: () => boolean): DragRotator {
  let yaw = 0
  let pitch = 0
  let velocity: number | null = null // null = not yet initialised to auto speed
  let dragging = false
  let lastX = 0
  let lastY = 0
  let lastT = 0

  // Dragging across the full element width turns the globe half a revolution.
  const radiansPerPixel = () => Math.PI / Math.max(1, el.clientWidth)

  const onDown = (e: PointerEvent) => {
    if (!isEnabled() || e.button !== 0) return
    dragging = true
    lastX = e.clientX
    lastY = e.clientY
    lastT = e.timeStamp
    velocity = 0
    // Keep receiving move/up events even if the pointer leaves the element.
    el.setPointerCapture(e.pointerId)
  }

  const onMove = (e: PointerEvent) => {
    if (!dragging) return
    const k = radiansPerPixel()
    const dYaw = (e.clientX - lastX) * k
    yaw += dYaw
    pitch = Math.max(-MAX_PITCH, Math.min(MAX_PITCH, pitch + (e.clientY - lastY) * k))

    const dt = (e.timeStamp - lastT) / 1000
    if (dt > 0) velocity = 0.7 * (velocity ?? 0) + 0.3 * (dYaw / dt) // smoothed fling speed
    lastX = e.clientX
    lastY = e.clientY
    lastT = e.timeStamp
  }

  const onUp = (e: PointerEvent) => {
    if (!dragging) return
    dragging = false
    // If the pointer was held still before release, don't fling.
    if (e.timeStamp - lastT > 100) velocity = 0
    if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId)
  }

  el.addEventListener('pointerdown', onDown)
  el.addEventListener('pointermove', onMove)
  el.addEventListener('pointerup', onUp)
  el.addEventListener('pointercancel', onUp)

  return {
    update(dt, autoSpeed) {
      if (dragging) return { yaw, pitch }
      velocity ??= autoSpeed
      // Exponential easing: frame-rate independent "move a fraction of the way each frame".
      velocity += (autoSpeed - velocity) * (1 - Math.exp(-SPIN_EASE * dt))
      pitch *= Math.exp(-PITCH_EASE * dt)
      yaw += velocity * dt
      return { yaw, pitch }
    },
    dispose() {
      el.removeEventListener('pointerdown', onDown)
      el.removeEventListener('pointermove', onMove)
      el.removeEventListener('pointerup', onUp)
      el.removeEventListener('pointercancel', onUp)
    },
  }
}
