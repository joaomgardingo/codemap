# codemap

**An animated map of how your code actually works.** Draw the services, queues and tables. Play a journey through them step by step, with real-looking data moving in and out. See what breaks and how the code handles it. Every claim points at a line of code, so the map fails to build the day the code stops saying it.

![Left: the usual picture of a system, a pile of stale diagrams, sticky notes and a long diff. Right: the same checkout in codemap, a request moving through the map with the retry log and the paid order row](docs/media/intro.jpg)

**[Open the live demo →](https://joaomgardingo.github.io/codemap/)**

![A journey playing through a small bookshop: the reader pays, the API charges the card with retries, and a worker sends the receipt](docs/media/hero.gif)

## Why

Architecture diagrams go stale the week they are drawn, and they never show what happens when something fails. codemap keeps the picture honest:

- **Anchored to code.** Every block, step and example names a file and a line it can find (`{ file: 'api/payments.ts', find: 'const MAX_ATTEMPTS = 3;' }`). If that line moves or changes, `npm run check` lists it, and the build stops.
- **Stories, not boxes.** A journey starts with a person ("A reader presses Pay") and follows the request hop by hop, with packets moving on the canvas and a caption that says what happens.
- **Failures are first class.** Each journey has cases: what can go wrong, and how the code handles it, or does not.
- **Readable by anyone.** A Product view in plain words, an Engineer view with file links and technical notes.

## What you get

### Journeys with example data

Each step can carry a sample: the request, the rows, the email, the log. New or changed columns light up as the data flows from input to output.

![The payment step: provider logs on the left, the paid order row on the right, and the code location in the side panel](docs/media/pr-mode.png)

### What can go wrong

Problem and fix cases play on the same canvas. A counterexample puts "what you would expect" next to "what actually happens".

![A failure case: the provider returns 503, and the order stays pending instead of failed](docs/media/failure-case.png)

### PR mode: before and after

Point a map at both sides of a pull request (or a GitLab merge request). Blocks and links get **new**, **changed** and **removed** marks, the side panel lists everything the change touches, and every journey switches between Before and After on the same step.

![Switching the payment step between Before (one attempt, then failure) and After (up to three attempts)](docs/media/before-after.gif)

Put the link in the PR description and reviewers see what the change does to the running system, not just the diff.

### Find anything

Press <kbd>Ctrl</kbd> <kbd>K</kbd> (or <kbd>/</kbd>) to jump to any journey, case, block or map.

![The search palette listing blocks and journeys that match "receipt"](docs/media/search.png)

### Works on a phone

The canvas fills the screen and follows the current step. Navigation is a drawer, details are a bottom sheet, and you pinch to zoom.

<p align="center"><img src="docs/media/phone.png" alt="The map on a phone: the payment step with Before and After buttons" width="300"></p>

## Quick start

Needs Node 23.6 or newer (it runs TypeScript directly, no build step for the CLI).

```sh
git clone https://github.com/joaomgardingo/codemap
cd codemap
npm install
npm run dev -- examples/bookshop
```

Open http://localhost:4320 and press **Play**.

## Map your own code

Maps live in `maps/`, which git ignores, so what you write about private code stays on your machine.

```sh
mkdir -p maps/my-app
cp examples/bookshop/map.ts maps/my-app/map.ts
npm run dev -- maps/my-app        # live preview, rebuilds on save
```

A map is one TypeScript file. This is the smallest useful one:

```ts
import type { MapConfig } from '../../src/types.ts';

export default {
  title: 'My app',
  // Read the main branch through git, whatever is checked out.
  sources: { api: { path: '../../../my-api', ref: 'origin/main' } },
  system: {
    id: 'system',
    title: 'My app',
    subtitle: 'What talks to what.',
    nodes: [
      { id: 'user', kind: 'person', at: [0, 0], short: 'user', title: 'A user', plain: 'Someone using the app.' },
      {
        id: 'api', kind: 'server', at: [2, 0], short: 'API', title: 'API', plain: 'Answers every request.',
        anchor: { file: 'api/src/server.ts', find: 'app.listen(' },
      },
    ],
    edges: [{ from: 'user', to: 'api', kind: 'request' }],
    journeys: [
      {
        id: 'login', title: 'A user signs in', trigger: 'Clicks Sign in',
        steps: [
          { id: 'user', say: 'A user enters their email and password.' },
          { id: 'api', say: 'The API checks the password.', code: { file: 'api/src/auth.ts', find: 'await verifyPassword(' } },
        ],
      },
    ],
  },
} satisfies MapConfig;
```

The full guide covers areas, deeper maps, cases, samples and crowds: [`skills/codemap/references/authoring.md`](skills/codemap/references/authoring.md). The bookshop example uses every feature: [`examples/bookshop/map.ts`](examples/bookshop/map.ts).

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev -- <map>` | Serves the map on http://localhost:4320 and rebuilds when the map changes. |
| `npm run check -- <map>` | Checks every anchor, sample and reference. Exits 1 and lists each problem. Good for CI. |
| `npm run share -- <map>` | Builds a self-contained page in `out/<map>/` that any static host can serve. |

Add `--working-tree` to read files from disk instead of the configured git refs.

## PR maps

Give a source a `base` and mark anchors that describe the old code with `at: 'base'`:

```ts
sources: {
  api: { path: '../../../my-api', ref: 'origin/my-feature', base: { ref: '<merge-base sha>' } },
},
change: { title: 'Retry payments', url: 'https://github.com/me/my-api/pull/42', summary: 'Checkout survives short outages.' },
```

Then add `change: 'added' | 'changed' | 'removed'` to blocks and edges, and write the journeys that change twice, linked with `version` and `pair`. Guide: [`skills/codemap/references/pr-mode.md`](skills/codemap/references/pr-mode.md).

## Use it with an AI agent

codemap is built to be driven by a coding agent (Claude Code, Codex, Cursor, or any agent that can run commands). Paste one of these prompts.

**Map a repository**

```text
Map how this repository works with codemap (https://github.com/joaomgardingo/codemap).
If ~/.codemap does not exist, clone it there and run npm install. Then read
~/.codemap/skills/codemap/SKILL.md and follow it step by step.
Focus on: <the feature or flow, for example "checkout, from cart to receipt">.
When `npm run check` passes, give me the local URL and what you left out.
```

**Explain a pull request**

```text
Use codemap (https://github.com/joaomgardingo/codemap) to show what <PR link> changes.
If ~/.codemap does not exist, clone it there and run npm install. Then read
~/.codemap/skills/codemap/SKILL.md and references/pr-mode.md, and follow them.
Give me the link and one line I can paste into the PR description.
```

**Install it as a skill** so "map this repo" or "map PR #42" is enough:

```sh
npx skills add joaomgardingo/codemap          # the skill clones the engine on first use
# or, from a clone of this repo:
ln -s "$PWD/skills/codemap" ~/.claude/skills/codemap
```

The skill makes the agent read the code before drawing, anchor every claim, run `npm run check` until it passes, look at the result in a browser, and report what it could not verify. Working on codemap itself? Agents start from [`AGENTS.md`](AGENTS.md).

## How it works

- `scripts/graph.ts` loads the map, reads each source (from a git ref through `git archive`, or from disk), resolves every anchor to a line number, validates samples and references, and writes `graph.json`.
- `src/` is a React app that renders `graph.json`: an isometric SVG canvas, a story card, a stepper, and side panels. No backend.
- `npm run share` builds the app and the graph into plain static files.

## License

[MIT](LICENSE)
