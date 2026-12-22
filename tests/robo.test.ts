import { expect, mock, test } from 'claude-code/testing'

import { LID, ROBO_H, ROBO_W, TICK, poseAt, roboShapes } from '../hooks/cache-art'

const NOW = Date.parse('2098-12-31T22:00:00Z')
const PROPS = { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 12, bodyColumns: 80, scroll: { offset: 0, bodyRows: 12 }, view: {} } as const
const resume = (seconds_since_last_response: number) => ({ source: 'resume', seconds_since_last_response, context_tokens: 770000, model: 'claude-opus-5-5' }) as const

test('no pose leaves the grid, and the feet stay on the ground', () => {
  for (const mood of ['work', 'rest', 'sleep'] as const) {
    for (let step = 0; step < 80; step++) {
      const shapes = roboShapes(poseAt(mood, step))
      expect(Math.min(...shapes.map(s => s.y))).toBeGreaterThanOrEqual(0)
      expect(Math.max(...shapes.map(s => s.x + s.w))).toBe(ROBO_W)
      expect(Math.abs(Math.max(...shapes.map(s => s.y + s.h)) - ROBO_H)).toBeLessThan(0.001)
    }
  }
})

test('Robo walks while Claude works, and holds still in the background or with less motion', async ($, on) => {
  mock.store(on)
  mock.clock(on, { now: NOW })
  on('session.start', ($, e) => ({ cwd: e.cwd }))
  on('session.usage', () => ({ value: { startedAt: 0, context: { window: 1000000 }, rateLimits: [] } }))
  on('classic.SessionStart', () => ({}))
  await $.session.start({ surface: 'desktop', isInteractive: true, cwd: '/work' })
  await $.classic.SessionStart(resume(18 * 60))

  const band = await $.ui.mount({ plugin: 'ribbon', surface: 'desktop', component: 'AbovePrompt', props: { ...PROPS, isWorking: true } })
  const look = async () => JSON.stringify((await band.findAll({ type: 'Box', in: 'robo-moves' })).map(b => b.props))
  const looks = new Set<string>()
  for (let i = 0; i < 4; i++) {
    await band.advance(TICK)
    looks.add(await look())
  }
  expect(looks.size).toBe(3)

  for (const still of [() => band.setWindowFocused(false), async () => { await band.setWindowFocused(true); await band.setMotionReduced(true) }]) {
    await still()
    const before = await look()
    await band.advance(TICK * 3)
    expect(await look()).toBe(before)
  }
  await band.unmount()
})

test('Robo sleeps once the cache is cold', async ($, on) => {
  mock.store(on)
  mock.clock(on, { now: NOW })
  on('session.start', ($, e) => ({ cwd: e.cwd }))
  on('session.usage', () => ({ value: { startedAt: 0, context: { window: 1000000 }, rateLimits: [] } }))
  on('classic.SessionStart', () => ({}))
  await $.session.start({ surface: 'desktop', isInteractive: true, cwd: '/work' })
  await $.classic.SessionStart(resume(3 * 24 * 3600))

  const band = await $.ui.mount({ plugin: 'ribbon', surface: 'desktop', component: 'AbovePrompt', props: PROPS })
  await band.advance(TICK)
  const lids = (await band.findAll({ type: 'Box', in: 'robo-moves' })).filter(b => b.props.height === LID * 0.18)
  expect(lids.length).toBe(2)
  const moves = await band.find({ key: 'robo-moves' })
  expect(JSON.stringify(moves?.props)).toContain('"mood":"sleep"')

  // The open card has the moon; his Z's come and go.
  const count = async (name: string) => (await band.findAll({ type: 'Box', in: 'robo-moves' })).filter(b => String(b.props.key).startsWith(`${name}-`)).length
  expect(await count('moon')).toBeGreaterThan(0)
  const zs = new Set<number>()
  for (let i = 0; i < 16; i++) {
    await band.advance(TICK)
    zs.add(await count('z'))
  }
  expect([...zs].sort()).toEqual([0, 1, 2])
  await band.unmount()
})
