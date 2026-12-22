import type { ClientModule, ClientSurface } from 'claude-code'

import { DOT, DOT_H } from './shapes'

// The dot of a session at work: it blinks, at the pace of the app's
// own sidebar. It holds steady in a background window and under reduced motion.

type Props = { color: string; faint: string }
type State = { step: number }

export const FADE = 300
export const FADE_STEPS = 4

const start = (surface: ClientSurface<State>): void => {
  let step = 0
  surface.every(FADE, () => {
    if (surface.isMotionReduced || !surface.isWindowFocused) return
    step = (step + 1) % FADE_STEPS
    surface.setState({ step })
  })
}
const started = new WeakSet<object>()

const Dot: ClientModule<Props, State> = ({ color, faint }, surface) => {
  const { Box } = surface.elements
  if (!started.has(surface)) {
    started.add(surface)
    start(surface)
  }
  const isStill = surface.isMotionReduced || !surface.isWindowFocused
  // Full for half the beat, faint for the other half.
  const step = isStill ? 0 : (surface.state?.step ?? 0)
  // Centred in the room it is given, so it sits level with the still dots.
  return (
    <Box width="100%" height="100%" alignItems="center">
      <Box key="dot" flexDirection="column" alignItems="center" width={1}>
        {DOT.map((w, i) => <Box key={`${i}`} width={w} height={DOT_H} backgroundColor={step >= 2 ? faint : color} />)}
      </Box>
    </Box>
  )
}

export default Dot
