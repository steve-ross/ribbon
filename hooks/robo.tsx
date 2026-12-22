import type { ClientModule, ClientSurface } from 'claude-code'

import { MOON, POSES, SCENE_W, TICK, poseAt, roboShapes, ZS } from './cache-art'
import type { Mood, Pose, Scene } from './cache-art'

// Robo, moving. This runs beside the app's own drawing, so a step redraws him
// and nothing else of the band. He holds still while the window is in the
// background, and always for a person who asked for less motion.

type Props = { mood: Mood; scene: Scene; hue: string; zHue: string; moonHue: string; pixW: number; pixH: number }
type State = { pose: Pose }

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

const Robo: ClientModule<Props, State> = ({ mood, scene, hue, zHue, moonHue, pixW, pixH }, surface) => {
  const { Box, Text } = surface.elements
  const isNew = !moods.has(surface)
  moods.set(surface, mood)
  if (isNew) start(surface)
  const isStill = surface.isMotionReduced || !surface.isWindowFocused
  const pose = isStill || !surface.state ? POSES[mood] : surface.state.pose
  const parts = [
    { name: 'px', color: hue, shapes: roboShapes(pose) },
    { name: 'moon', color: moonHue, shapes: SCENE_W[scene] === SCENE_W.moon ? MOON : [] },
  ]
  return (
    <Box position="relative" width="100%" height="100%">
      {parts.flatMap(({ name, color, shapes }) => shapes.map((r, i) => (
        <Box key={`${name}-${i}`} position="absolute" left={r.x * pixW} top={r.y * pixH} width={r.w * pixW} height={r.h * pixH} backgroundColor={color} />
      )))}
      {scene === 'day' ? null : ZS.slice(0, pose.zs).map(z => (
        <Box key={`z-${z.text}`} position="absolute" left={z.x * pixW} top={z.y * pixH}><Text color={zHue} bold>{z.text}</Text></Box>
      ))}
    </Box>
  )
}

export default Robo
