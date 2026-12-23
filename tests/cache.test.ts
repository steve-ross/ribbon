import { expect, mock, test } from 'claude-code/testing'

const NOW = Date.parse('2098-12-31T22:00:00Z')
const WINDOWS = [
  { kind: 'five_hour', percentUsed: 18, resetsAt: '2099-01-01T01:29:00Z' },
  { kind: 'seven_day', percentUsed: 1 },
]
const PROPS = {
  hasSurvey: false,
  isCollapsed: false,
  isWorking: false,
  maxRows: 12,
  bodyColumns: 80,
  scroll: { offset: 0, bodyRows: 12 },
  view: {},
} as const
const WARM_IDLE = 18 * 60 // 18 minutes: warm, cold in 42m
const COLD_IDLE = (3 * 24 + 9) * 3600 // 3d 9h: cold

test('a warm cache shows Robo, the WARM chip and the minutes left, folded', async ($, on) => {
  mock.store(on)
  mock.clock(on, { now: NOW })
  on('session.start', ($, e) => ({ cwd: e.cwd }))
  on('session.usage', () => ({ value: { startedAt: 0, context: { window: 1000000 }, rateLimits: WINDOWS } }))
  on('classic.SessionStart', () => ({}))
  await $.session.start({ surface: 'terminal', isInteractive: true, cwd: '/work' })
  await $.classic.SessionStart({ source: 'resume', seconds_since_last_response: WARM_IDLE, context_tokens: 770000, model: 'claude-opus-5-5' })

  const band = await $.ui.mount({ plugin: 'ribbon', surface: 'desktop', component: 'AbovePrompt', props: PROPS })
  expect(await band.find({ key: 'robo' })).toBeDefined()
  expect(await band.find({ text: ' WARM ' })).toBeDefined()
  expect(await band.find({ text: ' 42m' })).toBeDefined()
  expect(await band.find({ key: 'card' })).toBeUndefined()
  expect((await band.find({ key: 'cache-fold' }))?.props.label).toBe('Show the cache card')

  await band.press({ key: 'cache-fold' })
  expect(await band.find({ key: 'card' })).toBeDefined()
  await band.advance(300)
  expect((await band.find({ key: 'way', in: 'arrow-card' }))?.props.width).toBe('50%')
  expect((await band.find({ key: 'cache-fold' }))?.props.label).toBe('Hide the cache card')
  await band.unmount()
})

test('a cold cache opens the card with the re-cache price, and the usage label folds it to one row', async ($, on) => {
  mock.store(on)
  mock.clock(on, { now: NOW })
  on('session.start', ($, e) => ({ cwd: e.cwd }))
  on('session.usage', () => ({ value: { startedAt: 0, context: { window: 1000000 }, rateLimits: WINDOWS } }))
  on('classic.SessionStart', () => ({}))
  await $.session.start({ surface: 'terminal', isInteractive: true, cwd: '/work' })
  await $.classic.SessionStart({ source: 'resume', seconds_since_last_response: COLD_IDLE, context_tokens: 770000, model: 'claude-opus-5-5' })

  const band = await $.ui.mount({ plugin: 'ribbon', surface: 'desktop', component: 'AbovePrompt', props: PROPS })
  const card = await band.find({ key: 'card' })
  expect(card).toBeDefined()
  for (const text of ['3d 9h', 'warm 1h', 'cold now', 'RE-CACHE', '770k', '77% of 1M tokens', 'NEXT MESSAGE COSTS', 'YOU', '$12.32', '$6.16', '$3.08', '$0.77'])
    expect(JSON.stringify(card)).toContain(text)
  expect(card?.props.flexWrap).toBe('wrap')

  await band.press({ key: 'cache-fold' })
  await band.advance(300)
  expect(await band.find({ key: 'card' })).toBeUndefined()
  // One row has room for the price alone; the idle time is on the card.
  expect(await band.find({ text: '3d 9h' })).toBeUndefined()
  // Opus 5.5: 770k tokens at the 1-hour write price, 2 x $4 per million.
  expect(await band.find({ text: '$6.16' })).toBeDefined()
  await band.unmount()
})

test('squeezed, the folded cache stacks as a third block, then takes its own row', async ($, on) => {
  mock.store(on)
  mock.clock(on, { now: NOW })
  on('session.start', ($, e) => ({ cwd: e.cwd }))
  on('session.usage', () => ({ value: { startedAt: 0, context: { window: 1000000 }, rateLimits: WINDOWS } }))
  on('classic.SessionStart', () => ({}))
  await $.session.start({ surface: 'terminal', isInteractive: true, cwd: '/work' })
  await $.classic.SessionStart({ source: 'resume', seconds_since_last_response: WARM_IDLE, context_tokens: 770000, model: 'claude-opus-5-5' })

  const half = await $.ui.mount({ plugin: 'ribbon', surface: 'desktop', component: 'AbovePrompt', props: { ...PROPS, bodyColumns: 53 } })
  expect(await half.find({ key: 'block' })).toBeDefined()
  expect(await half.find({ text: '42m left' })).toBeDefined()
  expect(await half.find({ text: '$0.15' })).toBeDefined()
  await half.unmount()

  const narrow = await $.ui.mount({ plugin: 'ribbon', surface: 'desktop', component: 'AbovePrompt', props: { ...PROPS, bodyColumns: 33 } })
  expect(await narrow.find({ key: 'cache' })).toBeDefined()
  await narrow.press({ key: 'cache-fold' })
  // The cache row above already shows the chip, so the narrow card leaves it out.
  expect(JSON.stringify(await narrow.find({ key: 'card' }))).not.toContain(' WARM ')
  await narrow.unmount()
})

test('the terminal draws the cache as text, with no drawings and nothing to fold', async ($, on) => {
  mock.store(on)
  mock.clock(on, { now: NOW })
  on('session.start', ($, e) => ({ cwd: e.cwd }))
  on('session.usage', () => ({ value: { startedAt: 0, context: { window: 1000000 }, rateLimits: WINDOWS } }))
  on('classic.SessionStart', () => ({}))
  await $.session.start({ surface: 'terminal', isInteractive: true, cwd: '/work' })
  await $.classic.SessionStart({ source: 'resume', seconds_since_last_response: COLD_IDLE, context_tokens: 770000, model: 'claude-opus-5-5' })

  const band = await $.ui.mount({ plugin: 'ribbon', surface: 'terminal', component: 'AbovePrompt', props: PROPS })
  expect(await band.find({ text: ' COLD ' })).toBeDefined()
  expect(await band.find({ text: '$6.16' })).toBeDefined()
  expect(await band.findAll({ type: 'Svg' })).toEqual([])
  expect(await band.find({ key: 'cache-fold' })).toBeUndefined()
  expect(await band.find({ key: 'card' })).toBeUndefined()
  await band.unmount()
})

test('every colour is a theme key or a label\'s own, folded or open, warm or cold', async ($, on) => {
  mock.store(on)
  mock.clock(on, { now: NOW })
  on('session.start', ($, e) => ({ cwd: e.cwd }))
  on('session.usage', () => ({ value: { startedAt: 0, context: { window: 1000000 }, rateLimits: WINDOWS } }))
  on('classic.SessionStart', () => ({}))
  await $.session.start({ surface: 'terminal', isInteractive: true, cwd: '/work' })

  const KEYS = ['text', 'inverseText', 'inactive', 'subtle', 'suggestion', 'promptBorder', 'error', 'warning', 'autoAccept', '#565f89', '#006c86', '#5a3e8e', '#fbf1c7']
  for (const seconds_since_last_response of [WARM_IDLE, COLD_IDLE]) {
    await $.classic.SessionStart({ source: 'resume', seconds_since_last_response, context_tokens: 770000, model: 'claude-opus-5-5' })
    const band = await $.ui.mount({ plugin: 'ribbon', surface: 'desktop', component: 'AbovePrompt', props: PROPS })
    for (let i = 0; i < 2; i++) {
      const drawn = [...(await band.findAll({ type: 'Box' })), ...(await band.findAll({ type: 'Text' }))]
      const colours = drawn.flatMap(d => [d.props.color, d.props.backgroundColor, d.props.borderColor]).filter(c => c !== undefined)
      expect(colours.length).toBeGreaterThan(0)
      expect(colours.filter(c => !KEYS.includes(String(c)))).toEqual([])
      expect(await band.findAll({ type: 'Svg' })).toEqual([])
      await band.press({ key: 'cache-fold' })
    }
    await band.unmount()
  }
})

test('a cleared session drops the cache until the next reply', async ($, on) => {
  mock.store(on)
  mock.clock(on, { now: NOW })
  on('session.start', ($, e) => ({ cwd: e.cwd }))
  on('session.usage', () => ({ value: { startedAt: 0, context: { window: 1000000 }, rateLimits: WINDOWS } }))
  on('classic.SessionStart', () => ({}))
  await $.session.start({ surface: 'terminal', isInteractive: true, cwd: '/work' })
  await $.classic.SessionStart({ source: 'resume', seconds_since_last_response: COLD_IDLE, context_tokens: 770000, model: 'claude-opus-5-5' })
  await $.classic.SessionStart({ source: 'clear' })

  const band = await $.ui.mount({ plugin: 'ribbon', surface: 'desktop', component: 'AbovePrompt', props: PROPS })
  expect(await band.find({ key: 'robo' })).toBeUndefined()
  expect(await band.find({ text: ' 99% left' })).toBeDefined()
  await band.unmount()
})

test('on one row the folded cache wraps as one, so it never runs past the edge', async ($, on) => {
  mock.store(on)
  mock.clock(on, { now: NOW })
  on('session.start', ($, e) => ({ cwd: e.cwd }))
  on('session.usage', () => ({ value: { startedAt: 0, context: { window: 1000000 }, rateLimits: WINDOWS } }))
  on('classic.SessionStart', () => ({}))
  await $.session.start({ surface: 'terminal', isInteractive: true, cwd: '/work' })
  await $.classic.SessionStart({ source: 'resume', seconds_since_last_response: WARM_IDLE, context_tokens: 770000, model: 'claude-opus-5-5' })

  const band = await $.ui.mount({ plugin: 'ribbon', surface: 'desktop', component: 'AbovePrompt', props: PROPS })
  expect((await band.find({ key: 'row' }))?.props.flexWrap).toBe('wrap')
  const tail = JSON.stringify(await band.find({ key: 'tail' }))
  expect(tail).toContain(' 42m')
  expect(tail).toContain(' WARM ')
  await band.unmount()
})

test('a session with others nested under it counts them by state', async ($, on) => {
  mock.store(on)
  const clock = mock.clock(on, { now: NOW })
  on('session.start', ($, e) => ({ cwd: e.cwd }))
  on('session.usage', () => ({ value: { startedAt: 0, context: { window: 1000000 }, rateLimits: WINDOWS } }))
  let made = 0
  const row = (state: string, over: Record<string, unknown> = {}) => ({ sessionId: `s${++made}`, isArchived: false, nestedUnder: 'me', state, ...over })
  const rows = [row('working'), row('working'), row('needs_input'), row('idle'), row('idle', { nestedUnder: undefined, startedBy: 'me' }), row('working', { nestedUnder: 'other' }), row('unread', { isArchived: true })]
  on('mcp.call', ($, e) => ({ value: { isError: false, content: [{ type: 'text', text: JSON.stringify(e.tool === 'get_session' ? { sessionId: 'me' } : rows) }] } }))
  await $.session.start({ surface: 'desktop', isInteractive: true, cwd: '/work' })
  await clock.advance(1)

  const band = await $.ui.mount({ plugin: 'ribbon', surface: 'desktop', component: 'AbovePrompt', props: PROPS })
  const text = ((await band.find({ key: 'sessions' }))?.text ?? '').replace(/\s+/g, ' ')
  expect(text).toContain('SUB SESSIONS 5')
  expect(text.indexOf('1 needs you')).toBeGreaterThan(0)
  expect(text.indexOf('2 working')).toBeGreaterThan(text.indexOf('1 needs you'))
  expect(text).not.toContain('unread')
  await band.unmount()
})

const TOO_LONG = 'Error: result (265,314 characters across 5,890 lines) exceeds maximum allowed tokens.'
const nested = (id: string, state: string) => ({ sessionId: id, nestedUnder: 'me', state })

test('the count asks for short lists, merges them, and reads "none found" as none', async ($, on) => {
  mock.store(on)
  const clock = mock.clock(on, { now: NOW })
  on('session.start', ($, e) => ({ cwd: e.cwd }))
  on('session.usage', () => ({ value: { startedAt: 0, context: { window: 1000000 }, rateLimits: WINDOWS } }))
  // As the app does: a long list comes back as an error in words, not marked as an error.
  on('mcp.call', ($, e) => {
    const args = e.args as { limit?: number; linked?: boolean }
    const text =
      e.tool === 'get_session' ? JSON.stringify({ sessionId: 'me' })
      : (args.limit ?? 0) > 100 ? TOO_LONG
      : args.linked ? JSON.stringify([nested('a', 'working'), nested('old', 'idle')])
      : JSON.stringify([nested('a', 'working'), nested('b', 'idle')])
    return { value: { isError: false, content: [{ type: 'text', text }] } }
  })
  await $.session.start({ surface: 'desktop', isInteractive: true, cwd: '/work' })
  await clock.advance(1)

  const band = await $.ui.mount({ plugin: 'ribbon', surface: 'desktop', component: 'AbovePrompt', props: PROPS })
  const text = ((await band.find({ key: 'sessions' }))?.text ?? '').replace(/\s+/g, ' ')
  expect(text).toContain('SUB SESSIONS 3')
  expect(text).toContain('1 working')
  await band.unmount()
})

test('a count that fails at first is tried again', async ($, on) => {
  mock.store(on)
  const clock = mock.clock(on, { now: NOW })
  on('session.start', ($, e) => ({ cwd: e.cwd }))
  on('session.usage', () => ({ value: { startedAt: 0, context: { window: 1000000 }, rateLimits: WINDOWS } }))
  let ready = false
  on('mcp.call', ($, e) => {
    const text = !ready ? TOO_LONG : e.tool === 'get_session' ? JSON.stringify({ sessionId: 'me' }) : (e.args as { linked?: boolean }).linked ? 'No other sessions found.' : JSON.stringify([nested('a', 'idle')])
    return { value: { isError: false, content: [{ type: 'text', text }] } }
  })
  await $.session.start({ surface: 'desktop', isInteractive: true, cwd: '/work' })
  await clock.advance(1)
  const band = await $.ui.mount({ plugin: 'ribbon', surface: 'desktop', component: 'AbovePrompt', props: PROPS })
  expect(await band.find({ key: 'sessions' })).toBeUndefined()

  ready = true
  await clock.advance(60_000)
  expect(((await band.find({ key: 'sessions' }))?.text ?? '').replace(/\s+/g, ' ')).toContain('SUB SESSIONS 1 · all idle')
  await band.unmount()
})

test('a warm card prices this model from its cache and every other model at a fresh write', async ($, on) => {
  mock.store(on)
  mock.clock(on, { now: NOW })
  on('session.start', ($, e) => ({ cwd: e.cwd }))
  on('session.usage', () => ({ value: { startedAt: 0, context: { window: 1000000 }, rateLimits: WINDOWS } }))
  on('classic.SessionStart', () => ({}))
  await $.session.start({ surface: 'terminal', isInteractive: true, cwd: '/work' })
  await $.classic.SessionStart({ source: 'resume', seconds_since_last_response: WARM_IDLE, context_tokens: 770000, model: 'claude-opus-5-5' })

  const band = await $.ui.mount({ plugin: 'ribbon', surface: 'desktop', component: 'AbovePrompt', props: PROPS })
  await band.press({ key: 'cache-fold' })
  const card = JSON.stringify(await band.find({ key: 'card' }))
  // Opus reads its 770k at $0.20 per million. A cache belongs to one model, so the
  // others pay the 1-hour write: Fable 2 x $8, Sonnet 2 x $2, Haiku 2 x $0.50.
  for (const text of ['NEXT MESSAGE COSTS', '$0.15', '$12.32', '$3.08', '$0.77', 'yours is cached, a switch re-caches'])
    expect(card).toContain(text)
  expect(card).not.toContain('CACHED')
  await band.unmount()
})

test('Haiku pays its lower price for a prompt of up to 100K tokens', async ($, on) => {
  mock.store(on)
  mock.clock(on, { now: NOW })
  on('session.start', ($, e) => ({ cwd: e.cwd }))
  on('session.usage', () => ({ value: { startedAt: 0, context: { window: 1000000 }, rateLimits: WINDOWS } }))
  on('classic.SessionStart', () => ({}))
  await $.session.start({ surface: 'terminal', isInteractive: true, cwd: '/work' })
  await $.classic.SessionStart({ source: 'resume', seconds_since_last_response: COLD_IDLE, context_tokens: 100000, model: 'claude-haiku-5-5' })

  // 100k tokens at the 1-hour write price, 2 x $0.10 per million; over 100K it is 2 x $0.50.
  const band = await $.ui.mount({ plugin: 'ribbon', surface: 'terminal', component: 'AbovePrompt', props: PROPS })
  expect(await band.find({ text: '$0.02' })).toBeDefined()
  await band.unmount()
})

test('near its compaction window the card measures against it, says so, and puts /compact in the message box', async ($, on) => {
  mock.store(on)
  mock.clock(on, { now: NOW })
  on('session.start', ($, e) => ({ cwd: e.cwd }))
  // A 1M model held to a 400k compaction window, as /context reports it.
  const breakdown = { rawMaxTokens: 400000, isAutoCompactEnabled: true, autoCompactThreshold: 367000 }
  on('session.usage', () => ({ value: { startedAt: 0, context: { window: 1000000, breakdown }, rateLimits: WINDOWS } }))
  on('classic.SessionStart', () => ({}))
  let draft = 'half a thought'
  const fills: Array<{ text: string; mode: string }> = []
  const toasts: string[] = []
  on('prompt.read', () => ({ value: { text: draft, cursor: 0 } }))
  on('ui.toast', ($, e) => {
    toasts.push(e.text)
    return { value: undefined }
  })
  on('prompt.fill', ($, e) => {
    fills.push({ text: e.text, mode: e.mode })
    return { isFilled: true }
  })
  await $.session.start({ surface: 'terminal', isInteractive: true, cwd: '/work' })
  await $.classic.SessionStart({ source: 'resume', seconds_since_last_response: WARM_IDLE, context_tokens: 359000, model: 'claude-fable-5-2' })

  const band = await $.ui.mount({ plugin: 'ribbon', surface: 'desktop', component: 'AbovePrompt', props: PROPS })
  expect(await band.find({ text: ' compacts soon' })).toBeDefined() // folded, as a warm card starts
  await band.press({ key: 'cache-fold' })
  const card = JSON.stringify(await band.find({ key: 'card' }))
  expect(card).toContain('a smaller re-cache')
  expect(card).toContain('90% of 400k tokens')
  expect(card).toContain('auto-compacts at 367k')
  expect(card).not.toContain('1M')

  // A draft that can be read is left alone, and the person is told.
  await band.press({ key: 'compact-fill' })
  expect(fills.length).toBe(0)
  expect(toasts.length).toBe(1)
  // Added after whatever the box holds, never over it, and never sent.
  draft = ''
  await band.press({ key: 'compact-fill' })
  expect(fills.length).toBe(1)
  expect(fills[0]?.mode).toBe('append')
  expect(fills[0]?.text.startsWith('/compact ')).toBe(true)
  await band.unmount()
})

test('a session far from its window shows no compact button, and says when it last compacted', async ($, on) => {
  mock.store(on)
  mock.clock(on, { now: NOW })
  on('session.start', ($, e) => ({ cwd: e.cwd }))
  const breakdown = { rawMaxTokens: 400000, isAutoCompactEnabled: true, autoCompactThreshold: 367000 }
  on('session.usage', () => ({ value: { startedAt: 0, context: { window: 1000000, breakdown }, rateLimits: WINDOWS } }))
  on('classic.SessionStart', () => ({}))
  on('session.compact', ($, e) => ({ messages: e.messages }))
  await $.session.start({ surface: 'terminal', isInteractive: true, cwd: '/work' })
  await $.session.compact({ trigger: 'auto', messages: [{ role: 'user', text: 'hello', toolUses: [] }] })
  await $.classic.SessionStart({ source: 'resume', seconds_since_last_response: WARM_IDLE, context_tokens: 100000, model: 'claude-fable-5-2' })

  const band = await $.ui.mount({ plugin: 'ribbon', surface: 'desktop', component: 'AbovePrompt', props: PROPS })
  await band.press({ key: 'cache-fold' })
  const card = JSON.stringify(await band.find({ key: 'card' }))
  expect(card).toContain('25% of 400k tokens')
  expect(card).toContain('compacted 0m ago')
  expect(await band.find({ key: 'compact-fill' })).toBeUndefined()
  await band.unmount()
})

test('right after a compaction the row says so, and that the next message re-caches', async ($, on) => {
  mock.store(on)
  mock.clock(on, { now: NOW })
  on('session.start', ($, e) => ({ cwd: e.cwd }))
  const breakdown = { rawMaxTokens: 400000, isAutoCompactEnabled: true, autoCompactThreshold: 367000 }
  on('session.usage', () => ({ value: { startedAt: 0, context: { window: 1000000, breakdown }, rateLimits: WINDOWS } }))
  on('session.measure', ($, e) => ({ changed: e.changed }))
  on('classic.SessionStart', () => ({}))
  on('session.compact', ($, e) => ({ messages: e.messages }))
  await $.session.start({ surface: 'terminal', isInteractive: true, cwd: '/work' })
  await $.classic.SessionStart({ source: 'resume', seconds_since_last_response: WARM_IDLE, context_tokens: 359000, model: 'claude-fable-5-2' })
  await $.session.compact({ trigger: 'auto', messages: [{ role: 'user', text: 'hello', toolUses: [] }] })
  await $.classic.SessionStart({ source: 'compact' })

  const band = await $.ui.mount({ plugin: 'ribbon', surface: 'desktop', component: 'AbovePrompt', props: PROPS })
  expect(await band.find({ key: 'robo' })).toBeUndefined()
  expect(await band.find({ text: 'compacted 0m ago, next message re-caches' })).toBeDefined()
  await band.unmount()
})

test('a new size brings the real window with it, not the model limit alone', async ($, on) => {
  mock.store(on)
  mock.clock(on, { now: NOW })
  on('session.start', ($, e) => ({ cwd: e.cwd }))
  // Nothing itemized at first, as when a session resumes before it is bound.
  let breakdown: { rawMaxTokens: number; isAutoCompactEnabled: boolean; autoCompactThreshold: number } | undefined
  on('session.usage', () => ({ value: { startedAt: 0, context: { window: 1000000, breakdown }, rateLimits: WINDOWS } }))
  on('session.measure', ($, e) => ({ changed: e.changed }))
  on('classic.SessionStart', () => ({}))
  await $.session.start({ surface: 'terminal', isInteractive: true, cwd: '/work' })
  await $.classic.SessionStart({ source: 'resume', seconds_since_last_response: WARM_IDLE, context_tokens: 90000, model: 'claude-fable-5-2' })
  breakdown = { rawMaxTokens: 400000, isAutoCompactEnabled: true, autoCompactThreshold: 367000 }
  await $.session.measure({ context: { window: 1000000, tokens: 100000 }, rateLimits: [], changed: ['context'] })

  const band = await $.ui.mount({ plugin: 'ribbon', surface: 'desktop', component: 'AbovePrompt', props: PROPS })
  await band.press({ key: 'cache-fold' })
  expect(JSON.stringify(await band.find({ key: 'card' }))).toContain('25% of 400k tokens')
  await band.unmount()
})

test('opening the card reads the window again, so a changed auto-compact setting shows at once', async ($, on) => {
  mock.store(on)
  mock.clock(on, { now: NOW })
  on('session.start', ($, e) => ({ cwd: e.cwd }))
  let breakdown = { rawMaxTokens: 400000, isAutoCompactEnabled: true, autoCompactThreshold: 367000 }
  on('session.usage', () => ({ value: { startedAt: 0, context: { window: 1000000, breakdown }, rateLimits: WINDOWS } }))
  on('classic.SessionStart', () => ({}))
  await $.session.start({ surface: 'terminal', isInteractive: true, cwd: '/work' })
  await $.classic.SessionStart({ source: 'resume', seconds_since_last_response: WARM_IDLE, context_tokens: 200000, model: 'claude-fable-5-2' })

  const band = await $.ui.mount({ plugin: 'ribbon', surface: 'desktop', component: 'AbovePrompt', props: PROPS })
  expect(await band.find({ text: ' compacts soon' })).toBeUndefined()
  breakdown = { rawMaxTokens: 250000, isAutoCompactEnabled: true, autoCompactThreshold: 217000 }
  await band.press({ key: 'cache-fold' })
  const card = JSON.stringify(await band.find({ key: 'card' }))
  expect(card).toContain('80% of 250k tokens')
  expect(card).toContain('auto-compacts at 217k')
  await band.unmount()
})
