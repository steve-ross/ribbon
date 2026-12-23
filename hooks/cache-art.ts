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

// $ per million tokens: input, and the cache read, from Anthropic's pricing page
// (checked 2026-12-22). The 1-hour cache write is 2 times input. Haiku 5.5 is priced
// by prompt length: `short` is its price for a prompt of up to SHORT_MAX tokens.
export type Rate = { input: number; read: number }
export type Model = Rate & { id: string; NAME: string; short?: Rate }
export const SHORT_MAX = 100_000
export const MODELS: Model[] = [
  { id: 'fable', NAME: 'FABLE', input: 8, read: 0.2 },
  { id: 'opus', NAME: 'OPUS', input: 4, read: 0.2 },
  { id: 'sonnet', NAME: 'SONNET', input: 2, read: 0.1 },
  { id: 'haiku', NAME: 'HAIKU', input: 0.5, read: 0.05, short: { input: 0.1, read: 0.01 } },
]
/** The prices a prompt of this many tokens pays on a model. */
export const rateOf = (m: Model, tokens: number): Rate => (m.short && tokens <= SHORT_MAX ? m.short : m)

/** Which row of MODELS a model id belongs to, or null for one the card doesn't price. */
export const familyOf = (model: string | null | undefined): string | null => {
  const m = (model ?? '').toLowerCase()
  return MODELS.find(x => m.includes(x.id))?.id ?? null
}

export const coldCost = (m: Model, tokens: number): number => (tokens / 1e6) * rateOf(m, tokens).input * 2
export const warmCost = (m: Model, tokens: number): number => (tokens / 1e6) * rateOf(m, tokens).read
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
  /** The window the session really runs in: its compaction window where one is set, else the model's. */
  window: number
  /** Where auto-compact runs, in tokens; absent when it is off or not yet known. */
  compactAt?: number
  /** This session's MODELS id, or null when the model isn't priced. */
  mine: string | null
}

export const mineModel = (v: CacheView): Model | undefined => MODELS.find(m => m.id === v.mine)

// ---------- Robo ----------
// In pixels of his own grid. His parts overlap, so no seam shows where two meet part way through a screen pixel.
export type Shape = { x: number; y: number; w: number; h: number }
const ROBO_W = 8
export const ROBO_H = 7
/** Which of a drawing's colours a part takes. */
export type Tone = 'robo' | 'cap' | 'trim'
export type Part = Shape & { tone: Tone }
const HIP = 5.5
const BODY: Shape[] = [
  { x: 0, y: 1, w: 8, h: 2 }, { x: 0, y: 4, w: 8, h: 2 }, // above and below his eyes
  { x: 0, y: 1, w: 1, h: 5 }, { x: 2, y: 1, w: 4, h: 5 }, { x: 7, y: 1, w: 1, h: 5 }, // beside and between them
]
const ANTENNAE: Shape[] = [{ x: 2, y: 0, w: 1, h: 1.5 }, { x: 5, y: 0, w: 1, h: 1.5 }]
/** His nightcap, over the antennae: it leans right, and its tip hangs past his head. */
const CAP: Part[] = [
  { x: 1, y: -0.5, w: 6, h: 1.2, tone: 'cap' }, { x: 2, y: -1.4, w: 4.6, h: 1.2, tone: 'cap' },
  { x: 3, y: -2.3, w: 4.4, h: 1.2, tone: 'cap' }, { x: 7, y: -1.8, w: 1.5, h: 1.2, tone: 'cap' },
  { x: 7.7, y: -1.1, w: 1.3, h: 1.4, tone: 'cap' },
  { x: 0, y: 0.4, w: 8, h: 1.1, tone: 'trim' }, { x: 8.3, y: 0.2, w: 1.7, h: 1.7, tone: 'trim' },
]
const FEET = [{ x: 0, w: 1, pair: 'outer' }, { x: 7, w: 1, pair: 'outer' }, { x: 3, w: 2, pair: 'inner' }] as const
const EYES = [1, 6]
export const LID = 0.9

/** How far his body sinks, which feet are off the ground, whether his eyes are shut, and whether he wears his nightcap. */
export type Pose = { sink: number; lift: 'none' | 'outer' | 'inner'; isShut: boolean; hasCap: boolean }
/** Walking on the spot while Claude works, at rest while the cache is warm, asleep once it is cold. */
export type Mood = 'work' | 'rest' | 'sleep'

const STAND: Pose = { sink: 0, lift: 'none', isShut: false, hasCap: false }
/** Each mood holding still: the first draw, less motion, a window in the background. */
export const POSES: Record<Mood, Pose> = { work: STAND, rest: STAND, sleep: { ...STAND, sink: 0.5, isShut: true, hasCap: true } }

/** One step of the animation, in milliseconds. */
export const TICK = 220
const WALK: Pose[] = [{ ...STAND, lift: 'outer' }, { ...STAND, sink: 0.5 }, { ...STAND, lift: 'inner' }, { ...STAND, sink: 0.5 }]
/** Steps between blinks, and steps in one slow breath in or out. */
const BLINK = 20
const BREATH = 8

export const poseAt = (mood: Mood, step: number): Pose => {
  if (mood === 'sleep') return { ...POSES.sleep, sink: Math.floor(step / BREATH) % 2 === 0 ? 0.5 : 0 }
  const pose = mood === 'work' ? (WALK[step % WALK.length] ?? STAND) : STAND
  return step % BLINK === BLINK - 1 ? { ...pose, isShut: true } : pose
}

/** The room a mood's drawing takes, in his pixels; `top` is how much of it is above his antennae. */
export const roomOf = (mood: Mood): { w: number; h: number; top: number } =>
  POSES[mood].hasCap ? { w: 10, h: ROBO_H + 2.4, top: 2.4 } : { w: ROBO_W, h: ROBO_H, top: 0 }

/** Robo in a pose, from the top of his room, back to front. His feet stay on the ground, so he never shifts the row. */
export const roboParts = ({ sink, lift, isShut, hasCap }: Pose, top = 0): Part[] => {
  const body: Shape[] = [
    ...(hasCap ? [] : ANTENNAE).map(r => ({ ...r, y: r.y + sink })),
    ...BODY.map(r => ({ ...r, y: r.y + sink })),
    ...FEET.map(({ x, w, pair }) => ({ x, w, y: HIP + sink, h: (lift === pair ? 6.4 + sink : ROBO_H) - HIP - sink })),
    // His eyes are gaps: shut, a lid leaves a slit of each.
    ...(isShut ? EYES.map(x => ({ x: x - 0.25, y: 2.75 + sink, w: 1.5, h: LID })) : []),
  ]
  const cap = hasCap ? CAP.map(r => ({ ...r, y: r.y + sink })) : []
  return [...body.map(r => ({ ...r, tone: 'robo' as const })), ...cap].map(r => ({ ...r, y: r.y + top }))
}

/** How many of `cells` dots a share from 0 to 1 lights. */
export const lit = (share: number, cells: number): number =>
  Math.max(0, Math.min(cells, Math.round(share * cells)))
