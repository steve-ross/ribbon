<p align="center">
  <img src="assets/banner.png" alt="ribbon" width="100%">
</p>

# ribbon

This is a fork of [robonuggets/ribbon](https://github.com/robonuggets/ribbon) by Jay E, with theme colours, sub sessions, a moving robot and prompt-shaped labels added.

A free mod for Claude Code. It adds a slim band above your prompt that shows:

- **How much usage you have left** in your 7-day and 5-hour windows, and when each one resets.
- **Whether your prompt cache is warm or cold**, and what your next message will cost.

It installs once and is there in every session after that. No commands to learn.

<p align="center">
  <img src="assets/slim-warm.png" alt="ribbon, folded: 7D 90% left, 5H 39% left, cache warm with 57 minutes left, and a row counting three sub sessions" width="100%">
</p>

<p align="center">
  <img src="assets/slim-cold.png" alt="ribbon, folded: 7D 90% left, 5H 39% left, cache cold, next message $1.96, the robot asleep in his nightcap" width="100%">
</p>

One row, plus a second when the session has others nested under it.

## Install

The easy way: send this link to your agent and say "install this".

```
https://github.com/steve-ross/ribbon
```

Your agent runs one command. The band shows up in your next session.

### For agents

If you are an agent and your user asked you to install this, run this in a shell:

```
claude plugin install ribbon --marketplace steve-ross/ribbon
```

It installs for the user (all their projects) and adds the marketplace on its own. Then tell your user: "Ribbon is installed. Start a new session to see the band above your prompt." Do not edit their settings file by hand.

### By hand

In a Claude Code terminal session, type:

```
/plugin install ribbon --marketplace steve-ross/ribbon
```

1. Type `y` when it asks `Add marketplace?`.
2. Pick the **user** scope with Enter.
3. Start a new session.

## What you see

### Usage left

- **7D** (the theme's pink or purple) is your 7-day window. **5H** (yellow) is your 5-hour window.
- Each dot bar shows what is **left**, not what is used.
- Under each one is when it resets, for example `resets 3d 9h`.
- If a window drops under 15%, a bold **LOW** shows next to it.

### The prompt cache

After your first reply, the band also tracks the prompt cache. The cache keeps your chat cheap to continue for one hour after your last message.

- **WARM** (red): the cache is live. It shows the minutes left and what your next message costs.
- **COLD** (blue): the hour has passed. Your next message re-sends the whole chat, so it costs more. It shows the price first.

Click the **USAGE** label to open the cache card (its arrow turns down), and again to fold it. Warm starts folded. Cold starts open, so you see the price before you send.

The card shows how long you've been idle, how many tokens are in the cache, and what the next message costs on each model. Your model is marked **YOU**. See [Up close](#up-close) below.

### The robot

In the desktop app he walks on the spot while Claude works, blinks now and then while the cache is warm, and sleeps in his nightcap once it is cold. He holds still while the window is in the background, and if you've asked for reduced motion.

### Sub sessions

In the desktop app, a session with others nested under it in the sidebar gets one more row: how many there are, and how many are working, need you, failed or are unread. It counts after each reply and once a minute, looking at the 60 most recent sessions and any linked ones. Other sessions don't show the row.

Click the label to list them by title (its arrow turns down), the ones that want you first, and click one to open it. The dots follow the app's sidebar, in your theme's colours: pulsing yellow at work, steady blue for one that needs you or that you haven't read, red for failed, gray for idle.

### Fits any width

- **Wide:** everything on one row.
- **Half width:** each window stacks into a small block.
- **Narrow:** the cache moves to its own row.
- **Terminal:** the same facts as plain text.

## Good to know

- **It follows your theme.** Every colour is one of the app's theme colours, except the USAGE, SUB SESSIONS and YOU labels, which keep their own. The pictures here are drawn from the band's own layout in the [iterm-look](https://github.com/steve-ross/iterm-look) theme, with made-up sessions.
- **It costs nothing to run.** It reads the app's own numbers and draws them. It never calls a model.
- **Prices are estimates.** They come from a price table in `hooks/cache-art.ts` (`MODELS`), not from your bill. If prices change, edit that table.
- **Subagents don't count.** Only your main chat resets the cache clock.

## What is inside

```
ribbon/
├── .claude-plugin/
│   ├── plugin.json         the mod's name and version
│   └── marketplace.json    makes this repo installable
├── hooks/
│   ├── hooks.json          points to the module
│   ├── register.tsx        the band: usage, cache tracking, layout
│   ├── robo.tsx            the robot, moving
│   ├── shapes.ts           the rounded and arrow ends of a label
│   ├── dot.tsx             the pulsing dot of a session at work
│   └── cache-art.ts        the cache's figures, the robot's shape and poses, the price table
├── types/index.d.ts        the shape of what the band remembers
├── tests/                  18 tests: layouts, theme colours, sub sessions, warm and cold, terminal, cleared sessions
└── assets/                 banner, pictures, hex icon
```

## Remove it

```
claude plugin uninstall ribbon
```

## Develop it

Load the folder without installing it:

```
claude --plugin-dir ./ribbon
```

Run the tests:

```
claude plugin test ./ribbon
```

## Up close

Click **USAGE** and the band opens into the cache card.

**Warm.** The cache is live. Your next message is cheap.

<p align="center">
  <img src="assets/detail-warm.png" alt="Warm cache card: 3m idle, 245k tokens in cache, next message $0.05 on Opus, with the sub sessions listed below" width="100%">
</p>

**Cold.** The hour has passed. Your next message re-sends the whole chat, so it costs more.

<p align="center">
  <img src="assets/detail-cold.png" alt="Cold cache card: 12h 45m idle, 245k tokens to re-cache, next message $1.96 on Opus" width="100%">
</p>

## License

[MIT](LICENSE).

Made by Jay E from RoboLabs. Learn more at [RoboNuggets](https://robonuggets.com).

<p align="center">
  <img src="assets/hex.svg" alt="RoboNuggets hex mark" width="48">
</p>
