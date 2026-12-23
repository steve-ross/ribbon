import type { ClientModule, ClientSurface } from 'claude-code'

// The room a view opens into. This runs beside the app's own drawing, so each
// step resizes one empty strip: the band itself is drawn only as a slide starts
// and ends. The strip stands beside the view and holds the row to its height.

/** open: growing. rest: out of the way. */
export type Phase = 'open' | 'rest'
type Props = { phase: Phase; lines: number }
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
  if (phase === 'rest') return
  if (surface.isMotionReduced || !surface.isWindowFocused) {
    run.step = GROW_STEPS
    surface.post({ slid: phase })
    return
  }
  run.step = 0
  run.stop = surface.every(GROW_MS, () => {
    run.step += 1
    if (run.step === GROW_STEPS) {
      run.stop?.()
      run.stop = undefined
      surface.post({ slid: phase })
    }
    surface.setState({ step: run.step })
  })
}

const Grow: ClientModule<Props, State> = ({ phase, lines }, surface) => {
  const { Box } = surface.elements
  let run = runs.get(surface)
  if (!run) runs.set(surface, (run = { step: 0 }))
  if (run.phase !== phase) turn(surface, run, phase)
  return <Box key="strip" width={0} height={phase === 'rest' ? 0 : ease(run.step / GROW_STEPS) * lines} />
}

export default Grow
