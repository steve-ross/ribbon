/** One usage window: which one, how much is used (0 to 100), when it resets. */
export type Window = { kind: string; percentUsed: number; resetsAt?: string }

/**
 * The prompt cache as the band last saw it: when the main thread last sent a
 * request (clock milliseconds), how much context the next request re-sends,
 * the model's context window, and the model. `limit` is the window the session
 * really runs in when a compaction window makes it smaller than the model's,
 * and `compactAt` the token count where auto-compact runs; both absent until known.
 */
export type CacheFacts = { lastAt: number; tokens: number; window: number; limit?: number; compactAt?: number; model: string | null }

/** Whether the cache card is open, remembered only for the state it was set in. */
export type Fold = { mode: 'warm' | 'cold'; open: boolean }

/** One session under this one: its title, its sidebar state, the app's link that opens it, and how many sessions sit between it and this one. */
export type SubSession = { id: string; title: string; state: string; link: string; depth?: number }

/** Every session under this one in the desktop app, at any depth, counted by state and listed as a tree, the branches that want the person first. */
export type SubSessions = { total: number; working: number; waiting: number; unread: number; failed: number; list: SubSession[] }

/** Which way each view is sliding. A view at rest has no entry. */
export type Slide = { card?: 'open' | 'shut'; list?: 'open' | 'shut' }

declare module 'claude-code' {
  interface PluginState {
    'ribbon': { windows: Window[]; cache: CacheFacts | null; fold: Fold | null; subs: SubSessions | null; subsOpen: boolean; slide: Slide; compacted: number | null }
  }
}
