import type { ClientModule, ClientSurface } from 'claude-code'

import { GROW_MS, GROW_STEPS, OPEN, SHUT, SHUT_STEPS, pace } from './grow'
import { ARROW_H, SPILL, endStrips, pointerStrips } from './shapes'

// The arrow of a label that opens what is under it. Folded, it is the label's
// right end. As the view opens it rides round the end of the pill and along the
// bottom to the middle, and the end it left turns round. It lies over the label,
// so a press on it is handed on.

type Props = { isDown: boolean; fill: string }
/** `at`: how far along its way, 0 at the side and 1 under the middle. */
type State = { at: number }
type Run = { isDown: boolean; at: number; stop?: () => void }

const runs = new WeakMap<object, Run>()

const turn = (surface: ClientSurface<State>, run: Run, isDown: boolean): void => {
  run.isDown = isDown
  run.stop?.()
  run.stop = undefined
  const goal = isDown ? 1 : 0
  if (surface.isMotionReduced || !surface.isWindowFocused) {
    run.at = goal
    return
  }
  const from = run.at
  const steps = isDown ? GROW_STEPS : SHUT_STEPS
  let step = 0
  run.stop = surface.every(GROW_MS, () => {
    step += 1
    run.at = step >= steps ? goal : from + (goal - from) * pace(isDown ? OPEN : SHUT, step / steps)
    if (step >= steps) {
      run.stop?.()
      run.stop = undefined
    }
    surface.setState({ at: run.at })
  })
}

const Arrow: ClientModule<Props, State> = ({ isDown, fill }, surface) => {
  const { Box } = surface.elements
  let run = runs.get(surface)
  if (!run) {
    // Drawn for the first time it is where it belongs: only a press moves it.
    runs.set(surface, (run = { isDown, at: isDown ? 1 : 0 }))
    surface.onPointer(event => {
      if (event.type === 'down') surface.post({ pressed: true })
    })
  }
  if (run.isDown !== isDown) turn(surface, run, isDown)
  const pointer = pointerStrips(run.at, surface.columns - SPILL)
  return (
    <Box position="relative" width="100%" height={1 + ARROW_H}>
      <Box key="pill" position="absolute" top={0} left={0} right={SPILL} height={1}>
        {endStrips(run.at).map((s, i) => <Box key={`end-${i}`} position="absolute" top={s.y} right={s.right} width={s.w} height={s.h} backgroundColor={fill} />)}
        <Box key="way" position="absolute" top={0} left={0} width={`${pointer.reach}%`} height={1}>
          {pointer.strips.map((s, i) => <Box key={`tip-${i}`} position="absolute" top={s.y} right={s.right} width={s.w} height={s.h} backgroundColor={fill} />)}
        </Box>
      </Box>
    </Box>
  )
}

export default Arrow
