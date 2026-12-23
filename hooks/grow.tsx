import type { ClientModule, ClientSurface } from 'claude-code'

// The room a view opens into. This runs beside the app's own drawing, so each
// step resizes one empty strip: the band itself is drawn only as a slide starts
// and ends. The strip stands beside the view and holds the row to its height.

/** open: growing. hold: standing at full height, so the view can let go. shut: shrinking. rest: out of the way. */
export type Phase = 'open' | 'hold' | 'shut' | 'rest'
type Props = { phase: Phase; lines: number }
type State = { at: number }
type Run = { phase?: Phase; at: number; stop?: () => void }

/** Milliseconds to a step, about a frame, and steps from shut to open. */
export const GROW_MS = 16
export const GROW_STEPS = 12
const ease = (t: number): number => t * t * (3 - 2 * t)

const runs = new WeakMap<object, Run>()

const turn = (surface: ClientSurface<State>, run: Run, phase: Phase): void => {
  run.phase = phase
  run.stop?.()
  run.stop = undefined
  if (phase === 'rest') run.at = GROW_STEPS
  if (phase === 'hold') {
    run.at = GROW_STEPS
    surface.post({ slid: 'hold' })
  }
  if (phase !== 'open' && phase !== 'shut') return
  const goal = phase === 'open' ? GROW_STEPS : 0
  if (surface.isMotionReduced || !surface.isWindowFocused) {
    run.at = goal
    surface.post({ slid: phase })
    return
  }
  run.stop = surface.every(GROW_MS, () => {
    run.at += Math.sign(goal - run.at)
    if (run.at === goal) {
      run.stop?.()
      run.stop = undefined
      surface.post({ slid: phase })
    }
    surface.setState({ at: run.at })
  })
}

const Grow: ClientModule<Props, State> = ({ phase, lines }, surface) => {
  const { Box } = surface.elements
  let run = runs.get(surface)
  if (!run) runs.set(surface, (run = { at: 0 }))
  if (run.phase !== phase) turn(surface, run, phase)
  return <Box key="strip" width={0} height={phase === 'rest' ? 0 : ease(run.at / GROW_STEPS) * lines} />
}

export default Grow
