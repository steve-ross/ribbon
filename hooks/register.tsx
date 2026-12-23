import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, RenderElement } from 'claude-code'

import type { CacheFacts, Fold, Slide, SubSession, SubSessions, Window } from '../types'
import {
  MODELS, POSES, TTL_MIN, TTL_MS, WORD,
  coldCost, costOf, familyOf, fmtIdle, kindOf, lit, mineModel, roboParts, roomOf, tok, usd,
} from './cache-art'
import type { CacheView, Mood } from './cache-art'
import { ARROW_H, SPILL, ARROW, DOT, DOT_H, DOWN, DOWN_H, ROUND } from './shapes'

// A band above the prompt on the app's own surface, in the person's theme, with
// dot-matrix bars. Shows how much of each usage window is LEFT, 7-day first, then
// 5-hour; 7D takes the theme's pink or purple, 5H its yellow; a window under 15% adds a bold LOW.
//
// After the first reply it also shows the prompt cache: WARM (red, Robo awake)
// for an hour after the last request, then COLD (blue, Robo asleep) with what the
// next message costs to re-cache. Hide / Show folds the card; warm starts folded,
// cold starts open, and a choice holds until the cache flips. Zero token cost:
// it reads the engine's own figures and draws.

// Theme keys, so the band's text follows light and dark.
const TEXT = 'text'
const MUTED = 'inactive'
const EMPTY = 'subtle'
const HUE = { warm: 'error', cold: 'suggestion' } as const
/** Text on a filled chip. */
const INK = 'inverseText'

/** Dots in the card's idle timeline and context rows, and in each model's price bar. */
const CARD_DOTS = 14
const COST_DOTS = 6
/** An empty dot, and the card's divider: the app draws 'subtle' as dark as 'inactive', so both take the border's tone. */
const FAINT = 'promptBorder'
/** One of Robo's pixels, in monospaced cells: a cell is about twice as tall as wide. */
const PIX_W = 0.36
const PIX_H = 0.18

/**
 * The labels, in the colours of a shell prompt's segments, from a Tokyo Night
 * palette. The band's only fixed colours: the theme has no
 * names for them, and cream on each reads the same in light and dark.
 */
const PILL = { usage: '#565f89', sessions: '#006c86', you: '#5a3e8e', ink: '#fbf1c7' } as const

const CELLS = 10
const LOW_AT = 15
const TIGHT_CELLS = 6
/** How often the band redraws, so the countdown and the warm-to-cold flip stay current. */
const TICK_MS = 30_000

const windows = atom({ plugin: 'ribbon', key: 'windows' } as const, [] as Window[])
const cache = atom({ plugin: 'ribbon', key: 'cache' } as const, null as CacheFacts | null)
const fold = atom({ plugin: 'ribbon', key: 'fold' } as const, null as Fold | null)

const subs = atom({ plugin: 'ribbon', key: 'subs' } as const, null as SubSessions | null)
const subsOpen = atom({ plugin: 'ribbon', key: 'subsOpen' } as const, false)
const slide = atom({ plugin: 'ribbon', key: 'slide' } as const, {} as Slide)
/** When the conversation was last compacted (clock milliseconds), or null. */
const compacted = atom({ plugin: 'ribbon', key: 'compacted' } as const, null as number | null)

/** The share of the auto-compact threshold (or of the window, where auto-compact is off) past which the card says so. */
const NEAR = 0.8
/** What the card's button puts in the message box: the person reads it, edits it, and presses Enter. */
export const COMPACT_TEXT = '/compact Keep the current task, the decisions made and why, open questions, and the files, branches and pull requests in play.'

/** How often a session that has sub sessions counts them again. */
const SUBS_MS = 60_000
/** How many failed counts in a row before a session stops asking until its next reply. */
const SUBS_TRIES = 5
const APP_SESSIONS = 'ccd_session_mgmt'
/**
 * The app refuses a list that is too long, and a few hundred sessions is. So
 * this asks for the most recent ones, and for the linked ones however old.
 */
const LISTS = [{ limit: 60 }, { linked: true, limit: 60 }]

const callApp = async ($: EngineInterface, tool: string, args: Record<string, unknown>): Promise<unknown> => {
  const r = await $.mcp.call(APP_SESSIONS, tool, args)
  if (r.isError) return null
  for (const block of r.content) if (block.type === 'text' && typeof block.text === 'string') return JSON.parse(block.text)
  return null
}

type SessionRow = { sessionId?: string; nestedUnder?: string; startedBy?: string; isArchived?: boolean; state?: string; title?: string; link?: string }

/** One list of sessions, or null when the app answered with words instead (none found, or too long). */
const listSessions = async ($: EngineInterface, args: Record<string, unknown>): Promise<SessionRow[] | null> => {
  try {
    const rows = await callApp($, 'list_sessions', args)
    return Array.isArray(rows) ? (rows as SessionRow[]) : null
  } catch {
    return null
  }
}

/**
 * Each state the sidebar marks, in the order the list and the counts show them:
 * yellow and pulsing at work, a steady blue for one that wants the person.
 */
const STATES: Array<{ state: string; word: string; many?: string; color: string }> = [
  { state: 'needs_input', word: 'needs you', many: 'need you', color: 'suggestion' },
  { state: 'failed', word: 'failed', color: 'error' },
  { state: 'unread', word: 'unread', color: 'suggestion' },
  { state: 'working', word: 'working', color: 'warning' },
]
const rank = (state: string): number => {
  const i = STATES.findIndex(s => s.state === state)
  return i < 0 ? STATES.length : i
}
/** How deep the list indents; deeper sessions stay at this step. */
const DEPTH_MAX = 3

/** The sessions under one, as a flat tree: each followed by its own, the branch holding the most pressing one first. */
const treeOf = (rows: SessionRow[], root: string): SubSession[] => {
  const under = new Map<string, SessionRow[]>()
  for (const r of rows) {
    const parent = r.nestedUnder ?? r.startedBy
    if (r.isArchived || !r.sessionId || !parent) continue
    under.set(parent, [...(under.get(parent) ?? []), r])
  }
  const seen = new Set([root])
  const walk = (id: string, depth: number): SubSession[] => (under.get(id) ?? [])
    .flatMap(r => {
      const own = r.sessionId ?? ''
      if (seen.has(own)) return []
      seen.add(own)
      return [[{ id: own, title: r.title || 'Untitled', state: r.state ?? 'idle', link: r.link ?? '', depth }, ...walk(own, depth + 1)]]
    })
    .sort((a, b) => Math.min(...a.map(x => rank(x.state))) - Math.min(...b.map(x => rank(x.state))))
    .flat()
  return walk(root, 0)
}

/** The card's height in lines by width, close enough to slide to; at rest it takes its own. */
const CARD_LINES = { wide: 6.25, stacked: 10, tight: 14 }
/** The note under the prices, which a cold card leaves out. */
const NOTE_LINES = 0.85
/** Longest a slide may take: past this the view is put at rest, in case its moving part went quiet. */
const SLIDE_MAX_MS = 1500
type Part = 'card' | 'list'
const guards: { [part in Part]?: { cancel: () => void } } = {}

/** What a press on each label's moving arrow does: the same as on the label under it. */
const presses: { [part in Part]?: () => Promise<void> } = {}

const settle = async ($: EngineInterface, part: Part): Promise<void> => {
  guards[part]?.cancel()
  await update($, slide, s => ({ ...s, [part]: undefined }))
}

/**
 * Opens or closes a view: `flip` turns the switch, and the moving part
 * (grow.tsx) starts from the same press. Where it can't move, the switch is all.
 */
const slideTo = async ($: EngineInterface, part: Part, isOpening: boolean, canMove: boolean, flip: () => Promise<unknown>): Promise<void> => {
  if (!canMove) {
    await flip()
    await settle($, part)
    return
  }
  guards[part]?.cancel()
  await update($, slide, s => ({ ...s, [part]: isOpening ? 'open' : 'shut' }))
  guards[part] = $.clock.after(SLIDE_MAX_MS, () => settle($, part))
  await flip()
}

/** Most sessions the open list shows; the sidebar has the rest. */
const LIST_MAX = 10

const LINK = /^claude:\/\/claude\.ai\/[\w/-]+$/

/** Opens a session as a click on its link would; where the computer can't, beside this one. */
const openSession = async ($: EngineInterface, row: SubSession): Promise<void> => {
  try {
    if (LINK.test(row.link) && (await $.process.run(['open', row.link], { timeoutMs: 5000 })).exitCode === 0) return
  } catch {
    // no `open` here: ask the app instead
  }
  try {
    if (!(await $.mcp.call('ccd_window', 'open_session_in', { session_id: row.id, target: 'split' })).isError) return
  } catch {
    // said below
  }
  $.ui.toast(`Couldn't open "${row.title}". Open it from the sidebar.`)
}

/**
 * Counts the sessions under this one in the desktop app's sidebar, at any
 * depth, by state. Only the app has that list: anywhere else the call fails and the band
 * shows no counts.
 */
const countSubs = async ($: EngineInterface): Promise<void> => {
  let found: SubSessions | null = null
  try {
    const self = (await callApp($, 'get_session', { session_id: 'self' })) as { sessionId?: string } | null
    const lists = self?.sessionId ? (await Promise.all(LISTS.map(args => listSessions($, args)))).filter(l => l !== null) : []
    if (self?.sessionId && lists.length > 0) {
      const rows = [...new Map(lists.flat().map(r => [r.sessionId, r] as const)).values()]
      const list = treeOf(rows, self.sessionId)
      const count = (state: string) => list.filter(r => r.state === state).length
      found = { total: list.length, working: count('working'), waiting: count('needs_input'), unread: count('unread'), failed: count('failed'), list }
    }
  } catch {
    found = null
  }
  await update($, subs, () => found)
}

const NAMES: Record<string, string> = { seven_day: '7D', five_hour: '5H', spend_limit: 'SPEND' }
const ORDER: Record<string, number> = { seven_day: 0, five_hour: 1 }
const COLORS: Record<string, string> = { seven_day: 'autoAccept', five_hour: 'warning' }

const clean = (list: readonly Window[]): Window[] =>
  list
    .map(w => ({ kind: w.kind, percentUsed: w.percentUsed, resetsAt: w.resetsAt }))
    .sort((a, b) => (ORDER[a.kind] ?? 9) - (ORDER[b.kind] ?? 9))

const dots = (left: number, cells: number): { on: string; off: string } => {
  const n = Math.max(0, Math.min(cells, Math.round((left / 100) * cells)))
  return { on: '●'.repeat(n), off: '·'.repeat(cells - n) }
}

const fmtReset = (iso: string | undefined, now: number): string => {
  if (!iso) return ''
  const ms = Date.parse(iso) - now
  if (Number.isNaN(ms)) return ''
  if (ms <= 0) return 'resetting'
  const mins = Math.round(ms / 60000)
  if (mins < 60) return `${mins}m`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `${hours}h ${mins % 60}m`
  return `${Math.floor(hours / 24)}d ${hours % 24}h`
}

/** What the cache drawings read, or null until a request and its context size are known. */
export const viewOf = (c: CacheFacts | null, now: number): CacheView | null => {
  if (!c || c.lastAt <= 0 || c.tokens <= 0) return null
  const idleMs = Math.max(0, now - c.lastAt)
  return {
    mode: idleMs >= TTL_MS ? 'cold' : 'warm',
    idle: fmtIdle(idleMs),
    idleMin: Math.floor(idleMs / 60000),
    tokens: c.tokens,
    window: c.limit || c.window,
    compactAt: c.compactAt,
    mine: familyOf(c.model),
  }
}

const pull = async ($: EngineInterface): Promise<void> => {
  const u = await $.session.usage()
  await update($, windows, () => clean(u.rateLimits))
}

/**
 * The session's sizes as /context has them. `window` is the model's own limit;
 * `limit` is the window the session really runs in, which a compaction window
 * makes smaller (400k on a 1M model); `compactAt` is where auto-compact runs,
 * absent when it is off. The summary breakdown is a local estimate: no request.
 */
const sizes = async ($: EngineInterface) => {
  const u = await $.session.usage({ breakdown: 'summary' })
  const b = u.context.breakdown
  return {
    tokens: u.context.tokens,
    window: u.context.window,
    limit: b?.rawMaxTokens || undefined,
    compactAt: b?.isAutoCompactEnabled ? b.autoCompactThreshold : undefined,
    hasBreakdown: b !== undefined,
  }
}

/** The window and the auto-compact point alone, for a setting changed since the last reply. */
const remeasure = async ($: EngineInterface): Promise<void> => {
  const u = await sizes($)
  if (u.hasBreakdown) await update($, cache, c => (c ? { ...c, limit: u.limit, compactAt: u.compactAt } : c))
}

/** Fresh context figures from the engine onto the cache facts, when it has them. */
const measure = async ($: EngineInterface, lastAt: number | null, model: string | null): Promise<void> => {
  const u = await sizes($)
  const m = model ?? (await $.session.model())
  await update($, cache, c => ({
    lastAt: lastAt ?? c?.lastAt ?? 0,
    tokens: u.tokens && u.tokens > 0 ? u.tokens : (c?.tokens ?? 0),
    window: u.window || c?.window || 0,
    limit: u.hasBreakdown ? u.limit : c?.limit,
    compactAt: u.hasBreakdown ? u.compactAt : c?.compactAt,
    model: m || c?.model || null,
  }))
}

export const register: Register = on => {
  let clientFailed = false
  on('ui.fault', ($, e, next) => {
    clientFailed = true
    return next(e)
  })

  on('ui.message', async ($, e, next) => {
    const pressed = e.element === 'arrow-card' ? presses.card : e.element === 'arrow-list' ? presses.list : undefined
    if (pressed) await pressed()
    const part = e.element === 'grow-card' ? 'card' : e.element === 'grow-list' ? 'list' : null
    const slid = (e.data as { slid?: unknown } | null)?.slid
    // A message about a slide since turned round is old news.
    if (part && slid && (await read($, slide))[part] === slid) await settle($, part)
    return next(e)
  })

  on('session.start', async ($, e, next) => {
    // A reload halfway through would leave a view stuck half open.
    await update($, slide, () => ({}))
    await pull($)
    $.clock.every(TICK_MS, () => $.ui.invalidate('ui.render'))
    // Counting waits for nothing and holds nothing up; only a session that has sub sessions keeps counting, and a failed count is tried again.
    $.clock.after(0, () => countSubs($))
    let failed = 0
    $.clock.every(SUBS_MS, async () => {
      const now = await read($, subs)
      failed = now === null ? failed + 1 : 0
      if (now === null ? failed <= SUBS_TRIES : now.total > 0) await countSubs($)
    })
    return next(e)
  })

  on('session.measure', async ($, e, next) => {
    if (e.changed.includes('rateLimits')) {
      await update($, windows, () => clean(e.rateLimits))
    }
    if (e.changed.includes('context') && e.context.tokens && e.context.tokens > 0) {
      const tokens = e.context.tokens
      // The event carries the model's window alone; the one the session runs in is asked for, or a first turn would read "of 1M".
      const u = await sizes($)
      const own = u.hasBreakdown ? { limit: u.limit, compactAt: u.compactAt } : {}
      await update($, cache, c => (c ? { ...c, ...own, tokens, window: e.context.window || c.window } : c))
    }
    return next(e)
  })

  // A resumed or forked session knows how long it was away and how big it is.
  on('classic.SessionStart', async ($, e, next) => {
    const r = await next(e)
    if (e.source === 'clear' || e.source === 'compact') {
      await update($, cache, () => null)
      await update($, fold, () => null)
      if (e.source === 'clear') await update($, compacted, () => null)
    } else if ((e.source === 'resume' || e.source === 'fork') && typeof e.seconds_since_last_response === 'number') {
      const now = await $.clock.now()
      const lastAt = now - e.seconds_since_last_response * 1000
      const { window, limit, compactAt } = await sizes($)
      const model = typeof e.model === 'string' ? e.model : await $.session.model()
      const tokens = typeof e.context_tokens === 'number' ? e.context_tokens : 0
      await update($, cache, () => ({ lastAt, tokens, window, limit, compactAt, model }))
    }
    return r
  }).catch(($, e, next) => next(e)) // a band that fails to seed never holds up the session

  // The main conversation compacted, by /compact, at its threshold or from a mod: the card says how long ago.
  on('session.compact', async ($, e, next) => {
    const r = await next(e)
    if (!e.agentId && e.trigger !== 'precompute' && !r.skip) {
      try {
        const now = await $.clock.now()
        await update($, compacted, () => now)
      } catch {
        // a note that fails to record never holds up a compaction
      }
    }
    return r
  })

  // Each main-thread request reads or writes the cache, so its start resets the hour.
  on('turn.step', async function* ($, e, next) {
    if (!e.agentId) {
      const now = await $.clock.now()
      await update($, cache, c => ({ tokens: 0, window: 0, model: null, ...c, lastAt: now }))
    }
    yield* next(e)
  })

  on('turn.complete', async ($, e, next) => {
    const r = await next(e)
    if (e.agentId) return r
    const now = await $.clock.now()
    const c = await read($, cache)
    // turn.step stamps the exact request time; when no step of this turn did, the turn's end is the floor.
    const lastAt = !c || now - c.lastAt > e.durationMs ? now : c.lastAt
    await measure($, lastAt, e.usage?.model ?? null)
    $.clock.after(0, () => countSubs($))
    return r
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props.hasSurvey) return next(e)

    const ui = $.ui.resolve(e)
    const { Box, Button, Text } = ui
    // Robo and the working dots move where the surface can run them, and hold still elsewhere or if one ever fails there.
    const Client = 'Client' in ui && !clientFailed ? ui.Client : null
    // The terminal keeps to one row of text: no Robo, no card, nothing to fold.
    const isApp = e.surface !== 'terminal'
    // The app's chat column is narrow whatever the screen, so the row is set in its small type.
    const size = isApp ? 'footnote' : undefined
    // A label shaped as a segment of the prompt: each end rounded or an arrow, pointing out.
    const end = (side: 'left' | 'right', widths: number[], fill: string) => (
      <Box key={side} flexDirection="column" flexShrink={0} alignItems={side === 'left' ? 'flex-end' : 'flex-start'}>
        {widths.map((w, i) => <Box key={`${side}-${i}`} flexGrow={1} width={w} backgroundColor={fill} />)}
      </Box>
    )
    const segment = (word: string, fill: string, left: number[], right: number[]) => (
      <Box key={`segment-${word}`} flexDirection="row" flexShrink={0} height={1} alignItems="stretch">
        {end('left', left, fill)}
        <Box flexShrink={0} alignItems="center" backgroundColor={fill}><Text size={size} color={PILL.ink} bold>{word}</Text></Box>
        {end('right', right, fill)}
      </Box>
    )
    // A label that opens what is under it: its arrow points on when folded, and down when open.
    const flag = (word: string, fill: string, isDown: boolean) => (
      <Box key={`flag-${word}`} flexDirection="column" flexShrink={0} alignItems="center">
        {segment(word, fill, ROUND, isDown ? ROUND : ARROW)}
        {isDown ? DOWN.map((w, i) => <Box key={`down-${i}`} width={w} height={DOWN_H} backgroundColor={fill} />) : null}
      </Box>
    )
    // Where the arrow can move it lies over the label, and rides from its side to under it.
    const opener = (part: Part, word: string, fill: string, isDown: boolean, wrap: (child: RenderElement) => RenderElement) => Client ? (
      <Box key={`opener-${part}`} position="relative" flexDirection="column" flexShrink={0} alignItems="flex-start">
        {wrap(segment(word, fill, ROUND, ARROW))}
        <Box key={`over-${part}`} position="absolute" top={0} left={0} right={-SPILL} height={1 + ARROW_H}>
          <Client key={`arrow-${part}`} module="./arrow.tsx" props={{ isDown, fill }} width="100%" height="100%" />
        </Box>
      </Box>
    ) : wrap(flag(word, fill, isDown))
    const list = await read($, windows)
    const now = await $.clock.now()
    const view = viewOf(await read($, cache), now)

    if (list.length === 0 && !view) {
      return (
        <Box paddingX={1}>
          <Text color={MUTED}>USAGE · waiting for the first reply</Text>
        </Box>
      )
    }

    const columns = e.props.bodyColumns ?? e.viewport?.columns ?? 100
    const kind = kindOf(columns)
    const isWide = kind === 'wide'
    const cells = kind === 'tight' ? TIGHT_CELLS : CELLS

    const parts = (w: Window) => {
      const left = Math.max(0, Math.round((100 - w.percentUsed) * 10) / 10)
      return {
        left,
        col: COLORS[w.kind] ?? TEXT,
        name: NAMES[w.kind] ?? w.kind.toUpperCase(),
        d: dots(left, cells),
        reset: fmtReset(w.resetsAt, now),
      }
    }

    // Wide: every window on one row. Narrow: each window is a block of three
    // lines (name and dots, percent left, reset time) so nothing wraps or clips.
    const wide = (w: Window, i: number) => {
      const p = parts(w)
      return (
        <Box key={`w-${i}`} flexDirection="row" flexShrink={0} height={1} alignItems="center" marginRight={1}>
          <Text size={size} color={MUTED} bold>{p.name} </Text>
          <Text size={size} color={p.col}>{p.d.on}</Text>
          <Text size={size} color={EMPTY}>{p.d.off}</Text>
          <Text size={size} color={p.col} bold> {p.left}% left</Text>
          {p.left < LOW_AT ? <Text size={size} color={TEXT} bold> LOW</Text> : null}
          {p.reset ? <Text size={size} color={MUTED}> · {p.reset}</Text> : null}
        </Box>
      )
    }

    const stacked = (w: Window, i: number) => {
      const p = parts(w)
      return (
        <Box key={`w-${i}`} flexDirection="column" flexShrink={0} marginRight={3}>
          <Box flexDirection="row">
            <Text color={MUTED} bold>{p.name} </Text>
            <Text color={p.col}>{p.d.on}</Text>
            <Text color={EMPTY}>{p.d.off}</Text>
          </Box>
          <Box flexDirection="row">
            <Text color={p.col} bold>{p.left}% left</Text>
            {p.left < LOW_AT ? <Text color={TEXT} bold> LOW</Text> : null}
          </Box>
          {p.reset ? <Text color={MUTED}>resets {p.reset}</Text> : null}
        </Box>
      )
    }

    // The cache card folds under the usage label once there is a cache to show.
    const mode = view?.mode
    const stored = await read($, fold)
    const open = isApp && mode !== undefined && (stored && stored.mode === mode ? stored.open : mode === 'cold')
    const toggle = async () => {
      if (mode) await slideTo($, 'card', !open, Client !== null && (!open || isWide), () => update($, fold, () => ({ mode, open: !open })))
      // The app's auto-compact setting may have moved since the last reply; the card shows it as it now is.
      if (mode && !open) await remeasure($)
    }
    const sliding = isApp ? await read($, slide) : {}
    // While a view slides it floats in a row as tall as the strip beside it; at rest it stands in the row itself.
    const roomFor = (part: Part, lines: number, isExact: boolean, child: RenderElement | RenderElement[]) => {
      const phase = sliding[part]
      return (
        <Box key={`${part}-room`} position="relative" flexDirection="row" alignItems="flex-start" {...(phase ? { overflow: 'hidden' as const } : {})}>
          {Client ? <Client key={`grow-${part}`} module="./grow.tsx" props={{ phase: phase ?? 'rest', lines: lines + ARROW_H, isExact }} /> : null}
          <Box key={`${part}-view`} flexDirection="column" minWidth={0} {...(phase ? { position: 'absolute' as const, top: 0, left: 0, right: 0 } : { flexGrow: 1 })}>
            {Client ? <Box key={`${part}-arrow-room`} height={ARROW_H} flexShrink={0} /> : null}
            {child}
          </Box>
        </Box>
      )
    }
    presses.card = toggle
    const label = (
      <Box key="label" flexShrink={0} marginRight={isWide ? 0.5 : 3}>
        {!isApp ? <Text color={TEXT} bold>USAGE</Text> : mode
          ? opener('card', 'USAGE', PILL.usage, open, child => <Button key="cache-fold" plain label={`${open ? 'Hide' : 'Show'} the cache card`} onPress={toggle}>{child}</Button>)
          : segment('USAGE', PILL.usage, ROUND, ARROW)}
      </Box>
    )
    const usage = list.length > 0
      ? list.map(isWide ? wide : stacked)
      : [<Box key="wait" flexShrink={0} marginRight={3}><Text color={MUTED}>waiting for the first reply</Text></Box>]

    // A session that others are nested under says how they are doing, on a row of its own.
    const s = await read($, subs)
    const sum: Record<string, number> = s ? { needs_input: s.waiting, failed: s.failed, working: s.working, unread: s.unread } : {}
    const counts = STATES.map(x => ({ ...x, n: sum[x.state] ?? 0 })).filter(x => x.n > 0)
    // A count kept from an earlier version has no list yet.
    const kids = isApp ? (s?.list ?? []) : []
    const isListed = kids.length > 0 && (await read($, subsOpen))
    const toggleList = async () => {
      await slideTo($, 'list', !isListed, Client !== null, () => update($, subsOpen, () => !isListed))
      if (!isListed) await countSubs($)
    }
    presses.list = toggleList
    const dot = (key: string, state: string) => {
      const color = STATES.find(x => x.state === state)?.color ?? MUTED
      return (
        <Box key={`dot-${key}`} flexShrink={0} width={2} height={1} alignItems="center">
          {!isApp ? <Text color={color}>●</Text> : state === 'working' && Client
            ? <Client key={`pulse-${key}`} module="./dot.tsx" props={{ color, faint: FAINT }} width="100%" height="100%" />
            : (
              <Box flexDirection="column" alignItems="center" width={1}>
                {DOT.map((w, i) => <Box key={`${i}`} width={w} height={DOT_H} backgroundColor={color} />)}
              </Box>
            )}
        </Box>
      )
    }
    // A button holds no moving part, so each dot sits beside the words that press.
    const press = (key: string, label: string, child: RenderElement) => kids.length > 0
      ? <Button key={key} plain label={label} onPress={toggleList}>{child}</Button>
      : child
    const verb = isListed ? 'Hide' : 'Show'
    const tally = s && s.total > 0 ? (
      <Box key="sessions" flexDirection="row" flexWrap="wrap" alignItems="flex-start" columnGap={2} paddingX={1}>
        <Box key="subs-label" flexDirection="row" flexShrink={0} alignItems="flex-start" gap={0}>
          {!isApp ? <Text color={TEXT} bold>SUB SESSIONS</Text> : kids.length > 0
            ? opener('list', 'SUB SESSIONS', PILL.sessions, isListed, child => press('subs-fold', `${verb} sub sessions`, child))
            : segment('SUB SESSIONS', PILL.sessions, ROUND, ARROW)}
          {press('subs-fold-total', `${verb} sub sessions, ${s.total} in all`, <Box height={1} alignItems="center"><Text size={size} color={MUTED}>{` ${s.total}${counts.length === 0 ? ' · all idle' : ''}`}</Text></Box>)}
        </Box>
        {counts.map(({ n, state, word, many, color }) => {
          const text = `${n} ${n > 1 && many ? many : word}`
          return (
            <Box key={`subs-${state}`} flexDirection="row" height={1} alignItems="center" flexShrink={0}>
              {dot(`count-${state}`, state)}
              {press(`subs-fold-${state}`, `${verb} sub sessions, ${text}`, <Box><Text size={size} color={color} bold>{text}</Text></Box>)}
            </Box>
          )
        })}
      </Box>
    ) : null
    const sessions = tally && kids.length > 0 ? (
      <Box key="subs" flexDirection="column">
        {tally}
        {isListed || sliding.list ? roomFor('list', Math.min(kids.length, LIST_MAX + 1), true, [...kids.slice(0, LIST_MAX).map(row => {
          const mark = STATES.find(x => x.state === row.state)
          return (
            <Box key={`subrow-${row.id}`} flexDirection="row" alignItems="center" paddingX={2}>
              {row.depth ? <Box key={`nest-${row.id}`} flexShrink={0} width={row.depth > DEPTH_MAX ? DEPTH_MAX * 2 : row.depth * 2} justifyContent="flex-end"><Text size={size} color={MUTED}>└ </Text></Box> : null}
              {dot(row.id, row.state)}
              <Box flexDirection="column" flexGrow={1} flexShrink={1} minWidth={0}>
                <Button key={`sub-${row.id}`} plain label={`Open ${row.title}, ${mark?.word ?? 'idle'}`} onPress={() => openSession($, row)}>
                  <Box key={`subcard-${row.id}`} flexDirection="row" hover={{ backgroundColor: 'userMessageBackground' }}>
                    <Box flexShrink={1} flexGrow={1} minWidth={0}><Text size={size} color={TEXT} wrap="truncate-end">{row.title}</Text></Box>
                    <Box flexShrink={0} marginLeft={2}><Text size={size} color={mark?.color ?? MUTED}>{mark?.word ?? 'idle'}</Text></Box>
                  </Box>
                </Button>
              </Box>
            </Box>
          )
        }), ...(kids.length > LIST_MAX ? [
          <Box key="subs-more" paddingX={4}><Text size={size} color={MUTED}>{`${kids.length - LIST_MAX} more in the sidebar`}</Text></Box>,
        ] : [])]) : null}
      </Box>
    ) : tally

    const compactedAt = await read($, compacted)
    const compactedNote = compactedAt ? `compacted ${fmtIdle(Math.max(0, now - compactedAt))} ago` : null

    // Before the first reply there is no cache to show: today's band, as it was. Nor is there
    // right after a compaction, until a reply caches the summary: the row says that instead.
    if (!view || !mode) {
      return (
        <Box flexDirection="column">
          <Box flexDirection="row" flexWrap="wrap" paddingX={1}>
            {label}
            {usage}
            {compactedNote ? <Text size={size} key="compacted" color={MUTED}>{`${compactedNote}, next message re-caches`}</Text> : null}
          </Box>
          {sessions}
        </Box>
      )
    }

    const cold = mode === 'cold'
    const hue = HUE[mode]
    const mine = mineModel(view)

    // The app rounds a bordered box; on the terminal a border would cost two rows, so the chip is text.
    const chip = (word: string) => isApp ? (
      <Box key={`chip-${word}`} flexShrink={0} borderStyle="round" borderColor={hue} backgroundColor={hue} paddingX={0} paddingY={0}>
        <Text size={size} color={INK} bold>{` ${word} `}</Text>
      </Box>
    ) : <Text key={`chip-${word}`} backgroundColor={hue} color={INK} bold>{` ${word} `}</Text>
    const mood: Mood = e.props.isWorking ? 'work' : cold ? 'sleep' : 'rest'
    const room = roomOf(mood)
    const hues = { robo: hue, cap: 'error', trim: MUTED }
    // A card on its way out keeps the moving Robo; the folded cache comes back with a still one, so nothing pops in at the end.
    const isCardDrawn = open || sliding.card !== undefined
    const roboAs = (canMove: boolean) => (
      <Box key="robo" mono position="relative" flexShrink={0} marginRight={1} width={room.w * PIX_W} height={room.h * PIX_H}>
        {Client && canMove ? (
          <Client key="robo-moves" module="./robo.tsx" props={{ mood, hues, pixW: PIX_W, pixH: PIX_H }} width="100%" height="100%" />
        ) : roboParts(POSES[mood], room.top).map((r, i) => (
          <Box key={`px-${i}`} position="absolute" left={r.x * PIX_W} top={r.y * PIX_H} width={r.w * PIX_W} height={r.h * PIX_H} backgroundColor={hues[r.tone]} />
        ))}
      </Box>
    )
    const badge = isApp ? [roboAs(!isCardDrawn), chip(WORD[mode])] : [chip(WORD[mode])]

    // Close to where the session compacts by itself, or to a full window where it doesn't.
    const edge = view.compactAt ?? view.window
    const isNear = edge > 0 && view.tokens >= edge * NEAR
    const soon = isNear ? <Text size={size} key="soon" color="warning" bold>{view.compactAt ? ' compacts soon' : ' nearly full'}</Text> : null

    // Folded on one row there is room for one figure: the price where it is known. The card has both.
    const isShort = kind === 'wide' && mine !== undefined
    const summary = cold
      ? [
          isShort ? null : <Text size={size} key="idle" color={hue} bold>{` ${view.idle}`}</Text>,
          mine && !isShort ? <Text size={size} key="dot" color={MUTED}> · </Text> : null,
          mine ? <Text size={size} key="cost" color={TEXT} bold>{`${isShort ? ' ' : ''}${usd(costOf(mine, mode, view.tokens))}`}</Text> : null,
        ]
      : [<Text size={size} key="left" color={hue} bold>{` ${Math.max(0, TTL_MIN - view.idleMin)}m${isWide ? '' : ' left'}`}</Text>]

    // The folded cache travels as one tail. Desktop text runs wider than the
    // columns count, so the row wraps: when the tail does not fit beside the
    // usage bars it drops to a line of its own instead of running past the edge.
    let rows
    if (kind === 'wide') {
      rows = (
        <Box key="row" flexDirection="row" flexWrap="wrap" paddingX={1} alignItems={isCardDrawn ? 'flex-start' : 'center'}>
          {label}
          {usage}
          {open ? null : (
            <Box key="tail" flexDirection="row" flexShrink={0} alignItems="center">
              {badge}
              {summary}
              {soon}
            </Box>
          )}
        </Box>
      )
    } else if (kind === 'stacked') {
      // The cache becomes a third stacked block, the same shape as 7D and 5H.
      rows = (
        <Box key="row" flexDirection="row" flexWrap="wrap" paddingX={1}>
          {label}
          {usage}
          {open ? null : (
            <Box key="block" flexDirection="column" flexShrink={0} marginRight={2}>
              <Box flexDirection="row" alignItems="center">{badge}</Box>
              <Text color={hue} bold>{cold ? `${view.idle} idle` : `${Math.max(0, TTL_MIN - view.idleMin)}m left`}</Text>
              {mine ? (
                <Box flexDirection="row">
                  <Text color={TEXT} bold>{usd(costOf(mine, mode, view.tokens))}</Text>
                  <Text color={MUTED}> next</Text>
                </Box>
              ) : null}
              {soon}
            </Box>
          )}
        </Box>
      )
    } else {
      // Narrow: the cache gets its own row under the usage blocks.
      rows = [
        <Box key="row" flexDirection="row" paddingX={1}>
          {label}
          {usage}
        </Box>,
        <Box key="cache" flexDirection="row" paddingX={1} alignItems="center">
          {badge}
          {summary}
          {soon}
        </Box>,
      ]
    }


    let card = null
    if (isCardDrawn) {
      const minsLeft = Math.max(0, TTL_MIN - view.idleMin)
      const dotRow = (filled: number, cells: number, onColor: string, offColor: string) => (
        <Box flexDirection="row">
          <Text size="caption" color={onColor}>{'●'.repeat(filled)}</Text>
          <Text size="caption" color={offColor}>{'●'.repeat(cells - filled)}</Text>
        </Box>
      )

      // Three zones of the same build: a small heading, the figure, a dot bar, a note.
      const heading = (text: string) => <Text size="caption" color={MUTED} bold>{text}</Text>
      const note = (text: string, color: string) => <Text size="caption" color={color}>{text}</Text>

      // How long since the last reply. Cold: the warm hour, then the cold since.
      const idle = (
        <Box key="zone-idle" flexDirection="column" flexShrink={0}>
          <Box flexDirection="row" alignItems="center" gap={1}>
            {heading('IDLE')}
            {kind === 'tight' ? null : chip(WORD[mode])}
          </Box>
          <Box flexDirection="row" alignItems="center">
            {kind === 'tight' ? null : roboAs(true)}
            <Text size="title" color={TEXT} bold>{view.idle}</Text>
          </Box>
          {cold
            ? dotRow(3, CARD_DOTS, HUE.warm, HUE.cold)
            : dotRow(lit(view.idleMin / TTL_MIN, CARD_DOTS), CARD_DOTS, HUE.warm, FAINT)}
          <Box flexDirection="row" justifyContent="space-between" gap={2}>
            {note(cold ? 'warm 1h' : 'last reply', cold ? HUE.warm : MUTED)}
            {note(cold ? 'cold now' : `cold in ${minsLeft}m`, HUE.cold)}
          </Box>
        </Box>
      )

      // A command only runs from the start of the box, so a draft is left alone. Where the box
      // can't be read (it then reads as empty) the text goes after what is there, never over it.
      const fillCompact = async () => {
        if ((await $.prompt.read()).text.trim() !== '') {
          $.ui.toast('The message box has a draft. Send or clear it, then press /compact now.')
          return
        }
        const { isFilled } = await $.prompt.fill({ text: COMPACT_TEXT, mode: 'append' })
        if (!isFilled) $.ui.toast("Couldn't fill the message box. Type /compact there instead.")
      }

      // The conversation's size, as a share of the window it really runs in.
      const share = view.window > 0 ? Math.min(1, view.tokens / view.window) : 0
      const context = (
        <Box key="zone-size" flexDirection="column" flexShrink={0}>
          {heading(cold ? 'RE-CACHE' : 'IN CACHE')}
          <Text size="title" color={TEXT} bold>{tok(view.tokens)}</Text>
          {dotRow(lit(share, CARD_DOTS), CARD_DOTS, hue, FAINT)}
          {view.window > 0 ? note(`${Math.round(share * 100)}% of ${tok(view.window)} tokens`, MUTED) : null}
          {isNear
            ? note(view.compactAt ? `auto-compacts at ${tok(view.compactAt)}` : 'window nearly full', 'warning')
            : compactedNote ? note(compactedNote, MUTED) : null}
          {isNear ? (
            <Button key="compact-fill" plain label="Put /compact in the message box" onPress={fillCompact}>
              <Box><Text size="caption" color={TEXT} bold>/compact now ›</Text></Box>
            </Button>
          ) : null}
        </Box>
      )

      // What the next message costs, by model. One scale for both states (the cold
      // write's top price), so a warm read shows as the tiny bar it is.
      const top = Math.max(...MODELS.map(m => coldCost(m, view.tokens)))
      const costs = (
        <Box key="zone-cost" flexDirection="column" flexShrink={0}>
          {heading('NEXT MESSAGE COSTS')}
          {MODELS.map(m => {
            const isMine = m.id === view.mine
            // A cache belongs to one model: a switch to another writes it again, at the cold price.
            const price = isMine ? costOf(m, mode, view.tokens) : coldCost(m, view.tokens)
            return (
              <Box key={`cost-${m.id}`} flexDirection="row" alignItems="center" gap={1}>
                <Box width={7} flexShrink={0}><Text size="caption" color={isMine ? hue : MUTED} bold={isMine}>{m.NAME}</Text></Box>
                {dotRow(top > 0 ? Math.max(1, lit(price / top, COST_DOTS)) : 1, COST_DOTS, isMine ? hue : MUTED, FAINT)}
                <Text size="caption" color={isMine ? TEXT : MUTED} bold={isMine} tabular>{usd(price)}</Text>
                {isMine ? segment('YOU', PILL.you, ARROW, ROUND) : null}
              </Box>
            )
          })}
          {isNear ? note('after compacting, a smaller re-cache', MUTED) : cold ? null : note(mine ? 'yours is cached, a switch re-caches' : 'a switch re-caches', MUTED)}
        </Box>
      )

      // Side by side with a hairline between where the band is wide; under that the zones wrap.
      const line = (key: string) => kind === 'wide' ? <Box key={key} width={0.12} flexShrink={0} backgroundColor={FAINT} /> : null
      card = (
        <Box key="card" flexDirection="row" flexWrap="wrap" columnGap={3} rowGap={2} paddingX={1} paddingTop={1} paddingBottom={1}>
          {idle}
          {line('line-1')}
          {context}
          {line('line-2')}
          {costs}
        </Box>
      )
    }

    return (
      <Box flexDirection="column">
        {rows}
        {card ? roomFor('card', CARD_LINES[kind] - (cold && !isNear ? NOTE_LINES : 0), isWide, card) : null}
        {sessions && isApp ? <Box key="gap" height={0.3} /> : null}
        {sessions}
      </Box>
    )
  })
}
