import type { ClientModule, ClientSurface } from 'claude-code'

// The room a view opens into. This runs beside the app's own drawing, so each
// step resizes one empty strip: the band itself is drawn only as a slide starts
// and ends. The strip stands beside the view and holds the row to its height. It
// stays at full height while the view is open, so a close can start at once.

/** open: growing. shut: shrinking. rest: open and still. */
export type Phase = 'open' | 'shut' | 'rest'
/** `isExact`: `lines` is the view's true height, so the strip may stand beside it unseen. */
type Props = { phase: Phase; lines: number; isExact: boolean }
/** `at`: how far open, 0 to 1. */
type State = { at: number }
type Run = { phase?: Phase; at: number; stop?: () => void }

/** Milliseconds to a step, about a frame, and the steps each way: leaving is a little quicker than arriving. */
export const GROW_MS = 16
export const GROW_STEPS = 18
export const SHUT_STEPS = 12

/** Each way's pace, as the four numbers of a CSS cubic-bezier. */
type Curve = readonly [number, number, number, number]
/** Quickly up to speed, then a long soft landing. */
export const OPEN: Curve = [0.25, 0, 0.1, 1]
/**
 * Up to speed and out, still moving at the end. A landing as soft as the other
 * way's would creep by part of a pixel a frame, and the chat above, which moves
 * with it, would shiver.
 */
export const SHUT: Curve = [0.3, 0, 0.7, 0.8]
/** Parts of a line the strip moves by: about a pixel, so no step lands between two. */
const PER_LINE = 20

export const pace = ([x1, y1, x2, y2]: Curve, t: number): number => {
  if (t <= 0) return 0
  if (t >= 1) return 1
  let low = 0
  let high = 1
  for (let i = 0; i < 20; i++) {
    const u = (low + high) / 2
    if (3 * u * (1 - u) ** 2 * x1 + 3 * u * u * (1 - u) * x2 + u ** 3 < t) low = u
    else high = u
  }
  return 3 * low * (1 - low) ** 2 * y1 + 3 * low * low * (1 - low) * y2 + low ** 3
}

const runs = new WeakMap<object, Run>()

const turn = (surface: ClientSurface<State>, run: Run, phase: Phase): void => {
  run.phase = phase
  run.stop?.()
  run.stop = undefined
  if (phase === 'rest') {
    run.at = 1
    return
  }
  // From wherever it is: a click halfway turns it round.
  const goal = phase === 'open' ? 1 : 0
  if (surface.isMotionReduced || !surface.isWindowFocused || run.at === goal) {
    run.at = goal
    surface.post({ slid: phase })
    return
  }
  const from = run.at
  const steps = phase === 'open' ? GROW_STEPS : SHUT_STEPS
  let step = 0
  run.stop = surface.every(GROW_MS, () => {
    step += 1
    run.at = step >= steps ? goal : from + (goal - from) * pace(phase === 'open' ? OPEN : SHUT, step / steps)
    if (step >= steps) {
      run.stop?.()
      run.stop = undefined
      surface.post({ slid: phase })
    }
    surface.setState({ at: run.at })
  })
}

const Grow: ClientModule<Props, State> = ({ phase, lines, isExact }, surface) => {
  const { Box } = surface.elements
  let run = runs.get(surface)
  if (!run) runs.set(surface, (run = { at: 0 }))
  if (run.phase !== phase) turn(surface, run, phase)
  return <Box key="strip" width={0} height={phase === 'rest' && !isExact ? 0 : Math.round(run.at * lines * PER_LINE) / PER_LINE} />
}

export default Grow
