// The cache's figures, prices and Robo's shape. Pure: nothing here touches the
// engine, and nothing here names a colour. The band draws all of it in theme keys.

export type Mode = 'warm' | 'cold'
export type Kind = 'wide' | 'stacked' | 'tight'

export const WORD: Record<Mode, string> = { warm: 'WARM', cold: 'COLD' }

/** The prompt cache lives an hour after the last request that read or wrote it. */
export const TTL_MIN = 60
export const TTL_MS = TTL_MIN * 60 * 1000

/** One row needs about 78 columns for two windows; under that, each window stacks. */
export const WIDE_AT = 78
/** Under this the dot bars shrink and the cache gets its own row. */
export const TIGHT_AT = 42

export const kindOf = (columns: number): Kind => (columns >= WIDE_AT ? 'wide' : columns >= TIGHT_AT ? 'stacked' : 'tight')

// $ per million tokens: input, and the cache read. The 1-hour cache write is 2 times
// input. Haiku 5.5 is $0.10 up to 100K tokens and $0.50 above; long sessions use the
// higher rate.
export type Model = { id: string; NAME: string; input: number; read: number }
export const MODELS: Model[] = [
  { id: 'fable', NAME: 'FABLE', input: 10, read: 0.25 },
  { id: 'opus', NAME: 'OPUS', input: 4, read: 0.2 },
  { id: 'sonnet', NAME: 'SONNET', input: 2, read: 0.2 },
  { id: 'haiku', NAME: 'HAIKU', input: 0.5, read: 0.05 },
]

/** Which row of MODELS a model id belongs to, or null for one the card doesn't price. */
export const familyOf = (model: string | null | undefined): string | null => {
  const m = (model ?? '').toLowerCase()
  return MODELS.find(x => m.includes(x.id))?.id ?? null
}

export const coldCost = (m: Model, tokens: number): number => (tokens / 1e6) * m.input * 2
export const warmCost = (m: Model, tokens: number): number => (tokens / 1e6) * m.read
export const costOf = (m: Model, mode: Mode, tokens: number): number => (mode === 'cold' ? coldCost(m, tokens) : warmCost(m, tokens))
export const usd = (n: number): string => '$' + n.toFixed(2)
export const tok = (n: number): string => (n >= 1e6 ? `${Number((n / 1e6).toFixed(1))}M` : `${Math.round(n / 1000)}k`)

/** Idle time the way the card writes it: 18m, 2h 5m, 3d 9h. */
export const fmtIdle = (ms: number): string => {
  const mins = Math.max(0, Math.floor(ms / 60000))
  if (mins < 60) return `${mins}m`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `${hours}h ${mins % 60}m`
  return `${Math.floor(hours / 24)}d ${hours % 24}h`
}

/** What every drawing of the cache reads. */
export type CacheView = {
  mode: Mode
  /** How long since the last request, written out: 3d 9h, 18m. */
  idle: string
  /** The same in whole minutes, for the warm countdown. */
  idleMin: number
  /** Context the next request re-sends. */
  tokens: number
  /** The model's context window. */
  window: number
  /** This session's MODELS id, or null when the model isn't priced. */
  mine: string | null
}

export const mineModel = (v: CacheView): Model | undefined => MODELS.find(m => m.id === v.mine)

// ---------- Robo ----------
// In pixels of his own grid. His parts overlap, so no seam shows where two meet part way through a screen pixel.
export type Shape = { x: number; y: number; w: number; h: number }
export const ROBO_W = 8
export const ROBO_H = 7
const HIP = 5.5
const BODY: Shape[] = [
  { x: 2, y: 0, w: 1, h: 1.5 }, { x: 5, y: 0, w: 1, h: 1.5 }, // antennae
  { x: 0, y: 1, w: 8, h: 2 }, { x: 0, y: 4, w: 8, h: 2 }, // above and below his eyes
  { x: 0, y: 1, w: 1, h: 5 }, { x: 2, y: 1, w: 4, h: 5 }, { x: 7, y: 1, w: 1, h: 5 }, // beside and between them
]
const FEET = [{ x: 0, w: 1, pair: 'outer' }, { x: 7, w: 1, pair: 'outer' }, { x: 3, w: 2, pair: 'inner' }] as const
const EYES = [1, 6]
export const LID = 0.9

/** How far his body sinks, which feet are off the ground, whether his eyes are shut, and how many Z's have risen. */
export type Pose = { sink: number; lift: 'none' | 'outer' | 'inner'; isShut: boolean; zs: number }
/** Walking on the spot while Claude works, at rest while the cache is warm, asleep once it is cold. */
export type Mood = 'work' | 'rest' | 'sleep'

const STAND: Pose = { sink: 0, lift: 'none', isShut: false, zs: 0 }
/** Each mood holding still: the first draw, less motion, a window in the background. */
export const POSES: Record<Mood, Pose> = { work: STAND, rest: STAND, sleep: { ...STAND, sink: 0.5, isShut: true, zs: 2 } }

/** One step of the animation, in milliseconds. */
export const TICK = 220
const WALK: Pose[] = [{ ...STAND, lift: 'outer' }, { ...STAND, sink: 0.5 }, { ...STAND, lift: 'inner' }, { ...STAND, sink: 0.5 }]
/** Steps between blinks, and steps in one slow breath in or out. */
const BLINK = 20
const BREATH = 8

export const poseAt = (mood: Mood, step: number): Pose => {
  if (mood === 'sleep') return { ...POSES.sleep, sink: Math.floor(step / BREATH) % 2 === 0 ? 0.5 : 0, zs: Math.floor(step / (BREATH / 2)) % 4 }
  const pose = mood === 'work' ? (WALK[step % WALK.length] ?? STAND) : STAND
  return step % BLINK === BLINK - 1 ? { ...pose, isShut: true } : pose
}

/** Robo in a pose. His feet stay on the ground, so no pose is taller than another. */
export const roboShapes = ({ sink, lift, isShut }: Pose): Shape[] => [
  ...BODY.map(r => ({ ...r, y: r.y + sink })),
  ...FEET.map(({ x, w, pair }) => ({ x, w, y: HIP + sink, h: (lift === pair ? 6.4 + sink : ROBO_H) - HIP - sink })),
  // His eyes are gaps: shut, a lid leaves a slit of each.
  ...(isShut ? EYES.map(x => ({ x: x - 0.25, y: 2.75 + sink, w: 1.5, h: LID })) : []),
]

// ---------- Night, to the right of him while he sleeps ----------
/** How wide the drawing is with him awake, with his Z's, and with the moon as well. */
export const SCENE_W = { day: ROBO_W, night: 16, moon: 23 } as const
export type Scene = keyof typeof SCENE_W

/** His Z's, as letters: at this size one drawn in pixels reads as an I. The small one leaves his head first. */
export const ZS = [{ text: 'z', x: 8.6, y: 1 }, { text: 'Z', x: 11.4, y: -0.8 }]

/** A crescent, open to the right. */
export const MOON: Shape[] = [
  { x: 17, y: 0.5, w: 3, h: 1 }, { x: 16, y: 1.5, w: 3, h: 1 }, { x: 16, y: 1.5, w: 2, h: 4 },
  { x: 16, y: 4.5, w: 3, h: 1 }, { x: 17, y: 5.5, w: 3, h: 1 }, { x: 17, y: 1, w: 1, h: 5 },
]

/** How many of `cells` dots a share from 0 to 1 lights. */
export const lit = (share: number, cells: number): number =>
  Math.max(0, Math.min(cells, Math.round(share * cells)))
