// The ends of a prompt segment, as widths of thin strips: no surface has a
// triangle to draw, and strips take any colour. Pure, so tests can read them.

/** Strips to an end, top to bottom: about one to a pixel of the label's height. */
export const STRIPS = 20
/** How far a rounded end and an arrow reach, in characters. */
export const ROUND_W = 1
export const ARROW_W = 1

const middles = Array.from({ length: STRIPS }, (_, i) => Math.abs((2 * i + 1) / STRIPS - 1))

/** Half a circle, widest in the middle. */
export const ROUND = middles.map(m => ROUND_W * Math.sqrt(1 - m * m))
/** A point, widest in the middle. */
export const ARROW = middles.map(m => ARROW_W * (1 - m))

/** An arrow pointing down: each strip's width, top to bottom, and how tall one is, in lines. */
export const DOWN = [1.75, 1.5, 1.25, 1, 0.75, 0.5, 0.25]
export const DOWN_H = 0.05

/** An indicator dot, about 6px across: drawn, since a font's own dots vary in size. */
export const DOT_H = 0.025
const DOT_W = 0.7
export const DOT = Array.from({ length: 12 }, (_, i) => DOT_W * Math.sqrt(1 - ((2 * i + 1) / 12 - 1) ** 2))

/** How far the arrow stands out under a label, in lines, and past its right edge, in characters. */
export const ARROW_H = DOWN.length * DOWN_H
export const SPILL = 1

/** A strip of the moving arrow: its top and height in lines, its width and its distance from the right in characters. */
export type Strip = { y: number; h: number; w: number; right: number }

/** Characters to a line's height, near enough to turn a shape by. */
const CH = 2.3
/** How deep the label's end is, in characters: its deepest strip. */
const END_W = Math.max(...ARROW)
/** The share of the way in which the label's end turns round and the arrow stands clear of it. */
const LIFT = 0.25
const lift = (at: number): number => Math.min(1, Math.max(0, at) / LIFT)

/** The label's right end, from an arrow (0) to round. */
export const endStrips = (at: number): Strip[] => ARROW.map((a, i) => {
  const w = a + (END_W * (ROUND[i] ?? 0) - a) * lift(at)
  return { y: i / STRIPS, h: 1 / STRIPS, w, right: END_W - w }
})

/**
 * The arrow `at` a share of its way round a label `columns` wide: quarter of the
 * way round its end, then along the bottom to the middle. `reach` is how much of
 * the label's width, in whole percent, its strips count their distance from the right of.
 */
export const pointerStrips = (at: number, columns: number): { reach: number; strips: Strip[] } => {
  const rx = END_W / CH
  const ry = 0.5
  const bend = (Math.PI / 2) * ((rx + ry) / 2)
  const straight = Math.max(0.1, (columns / 2 - END_W) / CH)
  const corner = bend / (bend + straight)
  const along = Math.max(0, (at - corner) / (1 - corner))
  const angle = (Math.PI / 2) * Math.min(1, at / corner)
  // Where it stands, from the centre of the round end, and which way is out.
  const px = rx * Math.cos(angle)
  const py = ry + ry * Math.sin(angle)
  const size = Math.hypot(Math.cos(angle) / rx, Math.sin(angle) / ry)
  const nx = Math.cos(angle) / rx / size
  const ny = Math.sin(angle) / ry / size
  const up = lift(at)
  const half = ((DOWN[0] ?? 0) / 2 / CH) * up
  // On the bend its foot sinks into the label, so no gap shows under a flat foot on a curve.
  const sink = 0.2 * Math.cos(angle) * up
  const corners = [
    [px - nx * sink - ny * half, py - ny * sink + nx * half],
    [px - nx * sink + ny * half, py - ny * sink - nx * half],
    [px + nx * ARROW_H * up, py + ny * ARROW_H * up],
  ] as const
  // A width in percent has to be whole: what rounding it moves, the strips' own distance takes back.
  const exact = 100 - 50 * along
  const reach = Math.round(exact)
  const slack = ((reach - exact) / 100) * Math.max(0, columns)
  const strips: Strip[] = []
  const h = 1 / STRIPS
  const top = Math.floor(Math.min(...corners.map(c => c[1])) / h + 1e-6)
  const bottom = Math.ceil(Math.max(...corners.map(c => c[1])) / h - 1e-6)
  for (let i = top; i < bottom && up > 0; i++) {
    const y = (i + 0.5) * h
    const xs: number[] = []
    corners.forEach((a, k) => {
      const b = corners[(k + 1) % 3]!
      if (a[1] > y !== b[1] > y) xs.push(a[0] + ((y - a[1]) / (b[1] - a[1])) * (b[0] - a[0]))
    })
    if (xs.length < 2) continue
    const [from, to] = [Math.min(...xs) * CH, Math.max(...xs) * CH]
    strips.push({ y: i * h, h, w: to - from, right: END_W * (1 - along) - to + slack })
  }
  return { reach, strips }
}
