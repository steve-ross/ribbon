<p align="center">
  <img src="assets/banner.png" alt="ribbon" width="100%">
</p>

# ribbon

This is a fork of [robonuggets/ribbon](https://github.com/robonuggets/ribbon) by Jay E, with theme colours, sub sessions, a moving robot and prompt-shaped labels added. The theme and clipping fixes are by [cc999-z](https://github.com/cc999-z), from pull requests [23](https://github.com/robonuggets/ribbon/pull/23) and [20](https://github.com/robonuggets/ribbon/pull/20) on the original.

A free mod for Claude Code. It adds a slim band above your prompt that shows:

- **How much usage you have left** in your 7-day and 5-hour windows, and when each one resets.
- **Whether your prompt cache is warm or cold**, and what your next message will cost.
- **How your sub sessions are doing**, when this is a [main session](#main-sessions) that others sit under.

It installs once and is there in every session after that. No commands to learn.

<p align="center">
  <img src="assets/ribbon-in-action.gif" alt="ribbon in action: the robot walks while Claude works; a click on USAGE slides the cache card open as the arrow travels round the label; a click on SUB SESSIONS slides open the list, with nested sessions indented; an hour later the card shows the cold price with the robot asleep in a nightcap" width="100%">
</p>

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

### Update it

```
claude plugin marketplace update steve-ross
claude plugin update ribbon@steve-ross
```

No restart needed, whatever the update command says: in the desktop app an open session picks up the new version on its next turn. If one doesn't, type `/reload-plugins` in it.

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

Past 80% of the point where the session compacts by itself, the band says **compacts soon** and the card adds a **/compact now** button. It puts `/compact` and a short keep-this instruction in the message box for you to edit and send; it never sends it. After a compaction the band says how long ago it was.

The window is the one your session runs in, so it follows the app's **Auto-compact at** setting. After you change that, open the card to see the new figures; a card that is already open catches up with the next reply.

### The robot

In the desktop app he walks on the spot while Claude works, blinks now and then while the cache is warm, and sleeps in his nightcap once it is cold. He holds still while the window is in the background, and if you've asked for reduced motion.

<p align="center">
  <img src="assets/robo-moves.gif" alt="The robot three times: walking on the spot, standing and blinking, and asleep in his nightcap, breathing slowly" width="60%">
</p>

Left to right: working, warm, cold. His colours here are picked for the picture. In the app they come from your theme.

### Main sessions

If you run one main session that hands work to others, its band keeps track of them. This is for the desktop app.

<p align="center">
  <img src="assets/main-session.png" alt="A main session's band with SUB SESSIONS open: six sessions listed, two of them indented under another, one needs you, one unread, two working, two idle" width="100%">
</p>

- **Nothing to set up.** A session becomes a main session when others sit under it in the sidebar, such as ones Claude started from it. Sessions with none under them don't show the row.
- **SUB SESSIONS** shows how many there are, and how many need you, failed, are working or are unread.
- **Click the label** to list them by title. Its arrow slides round the end of the label to point down, and the ones that want you come first. It lists up to 10, and says how many more are in the sidebar.
- **Sessions under a sub session** are indented below it and included in the counts. If one of them needs you, its whole branch moves up the list.
- **Click a title** to open that session.

The dots work like the app's sidebar, in your theme's colours:

| Dot | Meaning |
|---|---|
| Yellow, blinking | working |
| Blue | needs you, or has a reply you haven't read |
| Red | failed |
| Gray | idle |

**How it works.** After each reply and once a minute, the band asks the desktop app for your sessions and keeps the ones under this one, at any depth. It looks at the 60 most recent sessions plus any linked ones, and skips archived ones. It uses only their titles, states and links, never what was said in them, and no model is called.

### Opens and closes smoothly

In the desktop app the cache card and the session list slide open and shut in about a quarter of a second. If you've asked for reduced motion, they switch at once.

### Fits any width

- **Wide:** everything on one row.
- **Half width:** each window stacks into a small block.
- **Narrow:** the cache moves to its own row.
- **Terminal:** the same facts as plain text.

## Good to know

- **It follows your theme.** Every colour is one of the app's theme colours, except the USAGE, SUB SESSIONS and YOU labels, which keep their own. The pictures here are drawn from the band's own layout in the [snazzy-look](https://github.com/steve-ross/snazzy-look) theme, with made-up sessions.
- **It costs nothing to run.** It reads the app's own numbers and draws them. It never calls a model.
- **Prices are estimates.** They come from a price table in `hooks/cache-art.ts` (`MODELS`), not from your bill. If prices change, edit that table.
- **A cache belongs to one model.** On a warm card only your own model's row is the cached price. The other rows show what a switch to that model would cost, which is a fresh cache write.
- **The hour is an assumption.** The band takes the cache to live one hour after your last request, and prices a cold message as a 1-hour cache write (2 times input). If your sessions use the 5-minute cache, it goes cold sooner than the band says.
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
│   ├── dot.tsx             the blinking dot of a session at work
│   └── cache-art.ts        the cache's figures, the robot's shape and poses, the price table
├── types/index.d.ts        the shape of what the band remembers
├── tests/                  30 tests: layouts, theme colours, sub sessions, warm and cold, prices, terminal, cleared sessions, compacting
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

The original ribbon is made by Jay E from RoboLabs. Learn more at [RoboNuggets](https://robonuggets.com).

<p align="center">
  <img src="assets/hex.svg" alt="RoboNuggets hex mark" width="48">
</p>
