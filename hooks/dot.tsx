import type { ClientModule, ClientSurface } from 'claude-code'

// The dot of a session at work: it fades out and back, at the pace of the app's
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
  const { Text } = surface.elements
  if (!started.has(surface)) {
    started.add(surface)
    start(surface)
  }
  const isStill = surface.isMotionReduced || !surface.isWindowFocused
  // Full, dimmed, faint, dimmed.
  const step = isStill ? 0 : (surface.state?.step ?? 0)
  return <Text size="caption" color={step === 2 ? faint : color} dimColor={step % 2 === 1}>●</Text>
}

export default Dot
