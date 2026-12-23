import { expect, mock, test } from 'claude-code/testing'
import type { On } from 'claude-code'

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

  expect(await band.find({ key: 'down-0' })).toBeUndefined()

  await band.press({ key: 'subs-fold' })
  expect(await titles()).toEqual(['sub-c', 'sub-b', 'sub-a'])
  expect(await band.find({ key: 'down-0' })).toBeDefined()
  await band.press({ key: 'sub-c' })
  expect(ran).toEqual([['open', link('c')]])
  expect(shown).toEqual([])

  await band.press({ key: 'subs-fold' })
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

test('both views slide open and shut, and turn at once with less motion', async ($, on) => {
  const { clock } = app(on, [kid('a', 'idle'), kid('b', 'idle')])
  on('classic.SessionStart', () => ({}))
  await $.session.start({ surface: 'desktop', isInteractive: true, cwd: '/work' })
  await $.classic.SessionStart({ source: 'resume', seconds_since_last_response: 60, context_tokens: 770000, model: 'claude-opus-5-5' })
  await clock.advance(1)
  const band = await $.ui.mount({ plugin: 'ribbon', surface: 'desktop', component: 'AbovePrompt', props: PROPS })
  await band.advance(100)
  for (const [button, room] of [['subs-fold', 'list-room'], ['cache-fold', 'card-room']] as const) {
    const height = async () => (await band.find({ key: room }))?.props.height as number | undefined
    await band.press({ key: button })
    const heights = [await height()]
    for (let i = 0; i < 4; i++) { await clock.advance(35); heights.push(await height()) }
    for (let i = 1; i < heights.length; i++) expect(heights[i]!).toBeGreaterThan(heights[i - 1]!)
    await clock.advance(35)
    expect(await band.find({ key: room })).toBeDefined()
    expect(await height()).toBeUndefined()

    await band.press({ key: button })
    expect(await height()).toBeDefined()
    await clock.advance(35)
    await band.press({ key: button })
    await clock.advance(35 * 6)
    expect(await band.find({ key: room })).toBeDefined()
    expect(await height()).toBeUndefined()

    await band.press({ key: button })
    await clock.advance(35 * 6)
    expect(await band.find({ key: room })).toBeUndefined()
  }

  await band.setMotionReduced(true)
  await band.press({ key: 'subs-fold' })
  expect((await band.find({ key: 'list-room' }))?.props.height).toBeUndefined()
  await band.press({ key: 'subs-fold' })
  expect(await band.find({ key: 'list-room' })).toBeUndefined()
  await band.unmount()
})
