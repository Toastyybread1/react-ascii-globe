/** Width / height of one character cell. Monospace glyphs are roughly 0.6 as wide as tall. */
export const CHAR_ASPECT = 0.6

const TILE_H = 64
const TILE_W = Math.round(TILE_H * CHAR_ASPECT)

/**
 * Draw every character side by side, white on transparent, into a hidden canvas:
 *
 *   [ ][.][:][-][=][+][*][#][%][@]
 *
 * The canvas gets uploaded as a texture, and the fragment shader picks a tile by index.
 */
export function drawGlyphAtlas(chars: string): HTMLCanvasElement {
  // Array.from splits by Unicode code point, so emoji/accented chars stay whole.
  const glyphs = Array.from(chars)
  const canvas = document.createElement('canvas')
  canvas.width = TILE_W * glyphs.length
  canvas.height = TILE_H

  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('2D canvas not supported')

  const fontSize = Math.floor(TILE_H * 0.8)
  ctx.font = `${fontSize}px ui-monospace, Menlo, Consolas, monospace`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = '#fff'

  glyphs.forEach((ch, i) => {
    // Shrink unusually wide glyphs so they don't bleed into the neighbouring tile.
    const w = ctx.measureText(ch).width
    const scale = w > TILE_W * 0.9 ? (TILE_W * 0.9) / w : 1
    ctx.save()
    ctx.translate(i * TILE_W + TILE_W / 2, TILE_H / 2)
    ctx.scale(scale, scale)
    ctx.fillText(ch, 0, 0)
    ctx.restore()
  })

  return canvas
}

/** How many glyphs a chars string contains (code points, not UTF-16 units). */
export function glyphCount(chars: string): number {
  return Array.from(chars).length
}
