import { expect, mock, test } from 'claude-code/testing'
import type { On } from 'claude-code'

import { GROW_MS, GROW_STEPS, OPEN, SHUT, pace } from '../hooks/grow'
import { ARROW, ARROW_H, SPILL, endStrips, pointerStrips } from '../hooks/shapes'

const NOW = Date.parse('2098-12-31T22:00:00Z')
const PROPS = { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 12, bodyColumns: 80, scroll: { offset: 0, bodyRows: 12 }, view: {} } as const
const link = (id: string) => `claude://claude.ai/epitaxy/${id}`
const kid = (id: string, state: string, over = {}) => ({ sessionId: id, nestedUnder: 'me', title: `Title ${id}`, state, link: link(id), ...over })

/** An app with these sessions; answers what was run and which sessions it was asked to show. */
const app = (on: On, rows: unknown[], exitCode = 0) => {
  const ran: string[][] = []
  const shown: unknown[] = []
  mock.store(on)
  const clock = mock.clock(on, { now: NOW })
  on('session.start', ($, e) => ({ cwd: e.cwd }))
  on('session.usage', () => ({ value: { startedAt: 0, context: { window: 1000000 }, rateLimits: [{ kind: 'five_hour', percentUsed: 18 }] } }))
  on('process.run', ($, e) => {
    ran.push([...e.argv])
    return { value: { exitCode, stdout: '', stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }
  })
  on('mcp.call', ($, e) => {
    if (e.tool === 'open_session_in') shown.push(e.args)
    return { value: { isError: false, content: [{ type: 'text', text: JSON.stringify(e.tool === 'get_session' ? { sessionId: 'me' } : rows) }] } }
  })
  return { ran, shown, clock }
}

test('a click lists the sub sessions, those that want you first, and a click on one opens it', async ($, on) => {
  const { ran, shown, clock } = app(on, [kid('a', 'idle'), kid('b', 'working'), kid('c', 'needs_input')])
  await $.session.start({ surface: 'desktop', isInteractive: true, cwd: '/work' })
  await clock.advance(1)
  const band = await $.ui.mount({ plugin: 'ribbon', surface: 'desktop', component: 'AbovePrompt', props: PROPS })
  const titles = async () => (await band.findAll({ type: 'Button' })).map(b => String(b.props.key)).filter(k => /^sub-/.test(k))
  expect(await titles()).toEqual([])

  const arrowAt = async () => (await band.find({ key: 'way', in: 'arrow-list' }))?.props.width
  expect(await arrowAt()).toBe('100%')

  await band.press({ key: 'subs-fold' })
  expect(await titles()).toEqual(['sub-c', 'sub-b', 'sub-a'])
  await band.advance(300)
  expect(await arrowAt()).toBe('50%')
  await band.press({ key: 'sub-c' })
  expect(ran).toEqual([['open', link('c')]])
  expect(shown).toEqual([])

  await band.press({ key: 'subs-fold' })
  await band.advance(300)
  expect(await titles()).toEqual([])
  await band.unmount()
})

test('a link that is not the app\'s own is never run, and the app is asked instead', async ($, on) => {
  const { ran, shown, clock } = app(on, [kid('a', 'idle', { link: 'file:///Applications/Other.app' }), ...Array.from({ length: 11 }, (_, i) => kid(`x${i}`, 'idle'))])
  await $.session.start({ surface: 'desktop', isInteractive: true, cwd: '/work' })
  await clock.advance(1)
  const band = await $.ui.mount({ plugin: 'ribbon', surface: 'desktop', component: 'AbovePrompt', props: PROPS })
  await band.press({ key: 'subs-fold' })
  expect((await band.find({ key: 'subs-more' }))?.text).toContain('2 more in the sidebar')
  await band.press({ key: 'sub-a' })
  expect(ran).toEqual([])
  expect(shown).toEqual([{ session_id: 'a', target: 'split' }])
  await band.unmount()
})

test('a working session pulses, one that wants you holds a steady blue, an idle one is gray', async ($, on) => {
  const { clock } = app(on, [kid('w', 'working'), kid('n', 'needs_input'), kid('u', 'unread'), kid('i', 'idle')])
  await $.session.start({ surface: 'desktop', isInteractive: true, cwd: '/work' })
  await clock.advance(1)
  const band = await $.ui.mount({ plugin: 'ribbon', surface: 'desktop', component: 'AbovePrompt', props: PROPS })
  await band.press({ key: 'subs-fold' })

  const steady = async (id: string) => JSON.stringify(await band.find({ key: `dot-${id}` }))
  expect(await steady('n')).toContain('"backgroundColor":"suggestion"')
  expect(await steady('u')).toContain('"backgroundColor":"suggestion"')
  expect(await steady('i')).toContain('"backgroundColor":"inactive"')
  for (const id of ['n', 'u', 'i']) expect(await steady(id)).not.toContain('Client')

  const pulse = async () => JSON.stringify((await band.find({ key: '0', in: 'pulse-w' }))?.props.backgroundColor)
  const looks: string[] = []
  for (let i = 0; i < 4; i++) {
    await band.advance(300)
    looks.push(await pulse())
  }
  expect(looks).toEqual(['"warning"', '"promptBorder"', '"promptBorder"', '"warning"'])

  await band.advance(300)
  await band.setMotionReduced(true)
  expect(await pulse()).toBe('"warning"')
  await band.unmount()
})

test('a session under a sub session is listed under it, and brings its branch up when it wants you', async ($, on) => {
  const { clock } = app(on, [
    kid('a', 'working'), kid('b', 'idle'), kid('b1', 'needs_input', { nestedUnder: 'b' }), kid('b2', 'idle', { nestedUnder: 'b1' }),
    kid('other', 'failed', { nestedUnder: 'someone' }), kid('x', 'idle', { nestedUnder: 'y' }), kid('y', 'idle', { nestedUnder: 'x' }),
  ])
  await $.session.start({ surface: 'desktop', isInteractive: true, cwd: '/work' })
  await clock.advance(1)
  const band = await $.ui.mount({ plugin: 'ribbon', surface: 'desktop', component: 'AbovePrompt', props: PROPS })
  await band.press({ key: 'subs-fold' })
  const keys = (await band.findAll({ type: 'Button' })).map(b => String(b.props.key)).filter(k => /^sub-/.test(k))
  expect(keys).toEqual(['sub-b', 'sub-b1', 'sub-b2', 'sub-a'])
  expect(await band.find({ key: 'nest-b' })).toBeUndefined()
  expect((await band.find({ key: 'nest-b1' }))?.props.width).toBe(2)
  expect((await band.find({ key: 'nest-b2' }))?.props.width).toBe(4)
  expect(JSON.stringify(await band.drawn())).toContain(' 4')
  await band.unmount()
})

test('both views slide open and shut from the press, and turn at once with less motion', async ($, on) => {
  const { clock } = app(on, [kid('a', 'idle'), kid('b', 'idle')])
  on('classic.SessionStart', () => ({}))
  await $.session.start({ surface: 'desktop', isInteractive: true, cwd: '/work' })
  await $.classic.SessionStart({ source: 'resume', seconds_since_last_response: 60, context_tokens: 770000, model: 'claude-opus-5-5' })
  await clock.advance(1)
  const band = await $.ui.mount({ plugin: 'ribbon', surface: 'desktop', component: 'AbovePrompt', props: PROPS })
  for (const [button, part] of [['subs-fold', 'list'], ['cache-fold', 'card']] as const) {
    const strip = async () => (await band.find({ key: 'strip', in: `grow-${part}` }))?.props.height as number
    const floats = async () => (await band.find({ key: `${part}-view` }))?.props.position === 'absolute'
    const run = async (steps: number) => {
      const seen: number[] = []
      for (let i = 0; i < steps; i++) { await band.advance(GROW_MS); seen.push(await strip()) }
      return seen
    }

    await band.press({ key: button })
    expect(await floats()).toBe(true)
    const up = await run(GROW_STEPS - 1)
    for (let i = 1; i < up.length; i++) expect(up[i]!).toBeGreaterThanOrEqual(up[i - 1]!)
    await band.advance(GROW_MS * 2)
    expect(await floats()).toBe(false)
    const full = await strip()
    expect(up[0]!).toBeLessThan(full / 2)
    expect(full).toBeGreaterThanOrEqual(up.at(-1)!)

    // Shutting starts from full height at the press, with no redraw to wait for.
    await band.press({ key: button })
    expect(await floats()).toBe(true)
    const down = [full, ...(await run(5))]
    for (let i = 1; i < down.length; i++) expect(down[i]!).toBeLessThan(down[i - 1]!)
    // Halfway, a click turns it round.
    await band.press({ key: button })
    expect((await run(3)).at(-1)!).toBeGreaterThan(down.at(-1)!)
    await band.advance(GROW_MS * GROW_STEPS)
    expect(await floats()).toBe(false)

    await band.press({ key: button })
    expect(await band.findAll({ key: 'robo-moves' })).toHaveLength(1)
    await band.advance(GROW_MS * (GROW_STEPS + 1))
    expect(await band.find({ key: `${part}-room` })).toBeUndefined()
    expect(await band.findAll({ key: 'robo' })).toHaveLength(1)
  }

  // A moving part that goes quiet never leaves a view half open.
  await band.press({ key: 'subs-fold' })
  await clock.advance(1500)
  expect((await band.find({ key: 'list-view' }))?.props.position).toBeUndefined()

  await band.setMotionReduced(true)
  await band.press({ key: 'subs-fold' })
  expect(await band.find({ key: 'list-room' })).toBeUndefined()
  await band.press({ key: 'subs-fold' })
  expect((await band.find({ key: 'list-view' }))?.props.position).toBeUndefined()
  await band.unmount()
})

test('opening lands softly, and closing ends without a creep', () => {
  const speeds = (curve: typeof OPEN, steps: number) => {
    const at = Array.from({ length: steps + 1 }, (_, i) => pace(curve, i / steps))
    expect([at[0], at[steps]]).toEqual([0, 1])
    return at.slice(1).map((y, i) => y - at[i]!)
  }
  const up = speeds(OPEN, 18)
  expect(Math.min(...up)).toBeGreaterThan(0)
  expect(up.indexOf(Math.max(...up))).toBeLessThan(7)
  expect(up.at(-1)!).toBeLessThan(0.01)
  const down = speeds(SHUT, 12)
  expect(down[0]!).toBeLessThan(Math.max(...down) / 2)
  // On a card of about 125 pixels, more than four of them in the last frame.
  expect(down.at(-1)! * 125).toBeGreaterThan(4)
})

test('a press on the arrow itself opens the list too', async ($, on) => {
  const { clock } = app(on, [kid('a', 'idle')])
  await $.session.start({ surface: 'desktop', isInteractive: true, cwd: '/work' })
  await clock.advance(1)
  const band = await $.ui.mount({ plugin: 'ribbon', surface: 'desktop', component: 'AbovePrompt', props: PROPS })
  await band.pointer({ in: 'arrow-list', type: 'down', x: 1, y: 0 })
  expect(await band.find({ key: 'list-room' })).toBeDefined()
  await band.unmount()
})

test('the arrow leaves the side of the label, rounds its end, and stops under the middle', () => {
  const tip = (at: number) => {
    const { reach, strips } = pointerStrips(at, 16)
    return { reach, right: Math.min(...strips.map(s => s.right)), low: Math.max(...strips.map(s => s.y + s.h)) }
  }
  expect(pointerStrips(0, 16).strips).toEqual([])
  expect(endStrips(0).map(s => s.w)).toEqual(ARROW)
  const ways = Array.from({ length: 40 }, (_, i) => tip((i + 1) / 40))
  for (let i = 1; i < ways.length; i++) {
    expect(ways[i]!.reach).toBeLessThanOrEqual(ways[i - 1]!.reach)
    expect(ways[i]!.low).toBeGreaterThanOrEqual(ways[i - 1]!.low - 0.051)
    // Never past the room it is drawn in.
    expect(ways[i]!.right).toBeGreaterThan(-SPILL)
    expect(Number.isInteger(ways[i]!.reach)).toBe(true)
    expect(ways[i]!.low).toBeLessThan(1 + ARROW_H + 0.051)
  }
  const last = pointerStrips(1, 16)
  expect(last.reach).toBe(50)
  for (const s of last.strips) expect(Math.abs(s.right + s.w / 2)).toBeLessThan(0.001)
})
