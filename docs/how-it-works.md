# How codemap works

## A map is one TypeScript file

Maps live in `maps/`, which git ignores, so what you write about private code stays on your machine.

```sh
mkdir -p maps/my-app
cp examples/bookshop/map.ts maps/my-app/map.ts
npm run dev -- maps/my-app        # live preview, rebuilds on save
```

This is the smallest useful map:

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

There are 44 block kinds, from people and apps to queues, tables, payments and outside services. The full guide covers them, plus areas, deeper maps, cases, samples and crowds: [`skills/codemap/references/authoring.md`](../skills/codemap/references/authoring.md). The bookshop example uses every feature: [`examples/bookshop/map.ts`](../examples/bookshop/map.ts).

## Anchored to code

Every block, step and example names a file and a line it can find, such as `{ file: 'api/payments.ts', find: 'const MAX_ATTEMPTS = 3;' }`. If that line moves or changes, `npm run check` lists it and exits 1:

```text
1 problem: the map no longer matches the code:
  system/pay-after#4: "const MAX_ATTEMPTS = 3;" found 0 times in shop/api/payments.ts
```

Run it in CI and a map cannot quietly drift away from the code it describes.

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

Then add `change: 'added' | 'changed' | 'removed'` to blocks and edges, and write the journeys that change twice, linked with `version` and `pair`. Guide: [`skills/codemap/references/pr-mode.md`](../skills/codemap/references/pr-mode.md).

## Sharing a map

`npm run share` writes plain static files: the app, its styles, and `graph.json`. Put them on GitHub Pages, any static host, or an artifact store, and link the page from a PR or a doc. The [live demo](https://joaomgardingo.github.io/codemap/) is the bookshop example built this way.

## Using the skill from a clone

`npx skills add joaomgardingo/codemap` installs the agent skill. From a clone of this repo you can link it instead:

```sh
ln -s "$PWD/skills/codemap" ~/.claude/skills/codemap
```

## Inside

- `scripts/graph.ts` loads the map, reads each source (from a git ref through `git archive`, or from disk), resolves every anchor to a line number, validates samples and references, and writes `graph.json`.
- `src/` is a React app that renders `graph.json`: an isometric SVG canvas, a story card, a stepper, and side panels. No backend.
- `scripts/codemap.ts` holds the `dev`, `check` and `share` commands.

Working on codemap itself? Start from [`AGENTS.md`](../AGENTS.md).
