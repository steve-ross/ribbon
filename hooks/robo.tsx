import type { ClientModule, ClientSurface } from 'claude-code'

import { POSES, TICK, poseAt, roboParts, roomOf } from './cache-art'
import type { Mood, Pose, Tone } from './cache-art'

// Robo, moving. This runs beside the app's own drawing, so a step redraws him
// and nothing else of the band. He holds still while the window is in the
// background, and always for a person who asked for less motion.

type Props = { mood: Mood; hues: Record<Tone, string>; pixW: number; pixH: number }
type State = { pose: Pose }

/** What each instance last told the band about motion: only a moving part can see that setting. */
const told = new WeakMap<object, boolean>()

/** The mood each instance was last drawn with: its timer outlives the props it started under. */
const moods = new WeakMap<object, Mood>()

const start = (surface: ClientSurface<State>): void => {
  let step = 0
  let shown = ''
  surface.every(TICK, () => {
    if (surface.isMotionReduced || !surface.isWindowFocused) return
    const pose = poseAt(moods.get(surface) ?? 'rest', step++)
    const name = JSON.stringify(pose)
    if (name === shown) return
    shown = name
    surface.setState({ pose })
  })
}

const Robo: ClientModule<Props, State> = ({ mood, hues, pixW, pixH }, surface) => {
  const { Box } = surface.elements
  const isNew = !moods.has(surface)
  moods.set(surface, mood)
  if (isNew) start(surface)
  if (told.get(surface) !== !surface.isMotionReduced) {
    told.set(surface, !surface.isMotionReduced)
    surface.post({ moves: !surface.isMotionReduced })
  }
  const isStill = surface.isMotionReduced || !surface.isWindowFocused
  const pose = isStill || !surface.state ? POSES[mood] : surface.state.pose
  return (
    <Box position="relative" width="100%" height="100%">
      {roboParts(pose, roomOf(mood).top).map((r, i) => (
        <Box key={`${r.tone}-${i}`} position="absolute" left={r.x * pixW} top={r.y * pixH} width={r.w * pixW} height={r.h * pixH} backgroundColor={hues[r.tone]} />
      ))}
    </Box>
  )
}

export default Robo
