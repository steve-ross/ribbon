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
