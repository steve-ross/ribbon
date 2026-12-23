import type { ClientModule, ClientSurface } from 'claude-code'

// The room a view opens into. This runs beside the app's own drawing, so each
// step resizes one empty strip: the band itself is drawn only as a slide starts
// and ends. The strip stands beside the view and holds the row to its height. It
// stays at full height while the view is open, so a close can start at once.

/** open: growing. shut: shrinking. rest: open and still. */
export type Phase = 'open' | 'shut' | 'rest'
/** `isExact`: `lines` is the view's true height, so the strip may stand beside it unseen. */
type Props = { phase: Phase; lines: number; isExact: boolean }
type State = { step: number }
type Run = { phase?: Phase; step: number; stop?: () => void }

/** Milliseconds to a step, about a frame, and steps from shut to open. */
export const GROW_MS = 16
export const GROW_STEPS = 12
const ease = (t: number): number => t * t * (3 - 2 * t)

const runs = new WeakMap<object, Run>()

const turn = (surface: ClientSurface<State>, run: Run, phase: Phase): void => {
  run.phase = phase
  run.stop?.()
  run.stop = undefined
  if (phase === 'rest') {
    run.step = GROW_STEPS
    return
  }
  // From wherever it is: a click halfway turns it round.
  const goal = phase === 'open' ? GROW_STEPS : 0
  if (surface.isMotionReduced || !surface.isWindowFocused || run.step === goal) {
    run.step = goal
    surface.post({ slid: phase })
    return
  }
  run.stop = surface.every(GROW_MS, () => {
    run.step += Math.sign(goal - run.step)
    if (run.step === goal) {
      run.stop?.()
      run.stop = undefined
      surface.post({ slid: phase })
    }
    surface.setState({ step: run.step })
  })
}

const Grow: ClientModule<Props, State> = ({ phase, lines, isExact }, surface) => {
  const { Box } = surface.elements
  let run = runs.get(surface)
  if (!run) runs.set(surface, (run = { step: 0 }))
  if (run.phase !== phase) turn(surface, run, phase)
  return <Box key="strip" width={0} height={phase === 'rest' && !isExact ? 0 : ease(run.step / GROW_STEPS) * lines} />
}

export default Grow
