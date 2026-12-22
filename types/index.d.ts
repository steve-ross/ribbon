/** One usage window: which one, how much is used (0 to 100), when it resets. */
export type Window = { kind: string; percentUsed: number; resetsAt?: string }

/**
 * The prompt cache as the band last saw it: when the main thread last sent a
 * request (clock milliseconds), how much context the next request re-sends,
 * the model's context window, and the model.
 */
export type CacheFacts = { lastAt: number; tokens: number; window: number; model: string | null }

/** Whether the cache card is open, remembered only for the state it was set in. */
export type Fold = { mode: 'warm' | 'cold'; open: boolean }

/** One session nested under this one: its title, its sidebar state, and the app's link that opens it. */
export type SubSession = { id: string; title: string; state: string; link: string }

/** The sessions nested under this one in the desktop app, counted by state and listed, those that want the person first. */
export type SubSessions = { total: number; working: number; waiting: number; unread: number; failed: number; list: SubSession[] }

declare module 'claude-code' {
  interface PluginState {
    'ribbon': { windows: Window[]; cache: CacheFacts | null; fold: Fold | null; subs: SubSessions | null; subsOpen: boolean }
  }
}
