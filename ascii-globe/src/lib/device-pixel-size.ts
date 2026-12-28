/**
 * Watch an element and report its size in *device* pixels (CSS pixels × devicePixelRatio),
 * so a canvas can match the screen 1:1 and stay crisp on retina displays.
 * Returns a function that stops observing.
 */
export function observeDevicePixelSize(
  el: Element,
  onResize: (width: number, height: number) => void,
): () => void {
  const observer = new ResizeObserver((entries) => {
    for (const entry of entries) {
      let width: number
      let height: number
      // Exact device-pixel size (Chrome/Firefox). Avoids rounding blur at fractional DPRs.
      const exact = entry.devicePixelContentBoxSize?.[0]
      if (exact) {
        width = exact.inlineSize
        height = exact.blockSize
      } else {
        // Fallback (Safari): CSS size × DPR, rounded.
        const dpr = window.devicePixelRatio || 1
        const box = entry.contentBoxSize?.[0]
        width = Math.round((box ? box.inlineSize : entry.contentRect.width) * dpr)
        height = Math.round((box ? box.blockSize : entry.contentRect.height) * dpr)
      }
      onResize(Math.max(1, width), Math.max(1, height))
    }
  })

  try {
    observer.observe(el, { box: 'device-pixel-content-box' })
  } catch {
    observer.observe(el) // browsers that don't know that box type throw
  }

  return () => observer.disconnect()
}
