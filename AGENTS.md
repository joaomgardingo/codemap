# Working on codemap

codemap turns a map file (blocks, journeys, cases, samples, each anchored to a line of code) into an animated page. This file is for agents changing codemap itself. To *use* codemap on another codebase, follow [`skills/codemap/SKILL.md`](skills/codemap/SKILL.md).

## Layout

- `scripts/graph.ts`: loads a map, reads sources (git ref through `git archive`, or disk), resolves anchors, validates everything, returns `graph.json`. Every check that protects a map's truth lives here.
- `scripts/codemap.ts`: the `dev`, `check` and `share` commands.
- `src/`: the React app. `Scene.tsx` is the canvas, `App.tsx` the layout and navigation, `Sample.tsx` the example data, `types.ts` the model (single source of truth for map authors).
- `examples/bookshop/`: the reference map plus made-up `source/` and `source-before/` folders. It exercises every feature, PR mode included.
- `skills/codemap/`: the agent skill and its authoring guides.
- `docs/`: the tour and how-it-works pages; `docs/media/` holds their screenshots and GIFs of the bookshop example.

## Done means

- `npm run typecheck`, `npm test` and `npm run check -- examples/bookshop` all pass.
- A UI change is checked in a browser on `npm run dev -- examples/bookshop`, at 1920x1080 and at 390x844, with a journey played through. Re-capture the affected `docs/media/` image when the UI it shows changes.
- A new model field is in `types.ts`, validated in `graph.ts`, used in `examples/bookshop/map.ts`, and documented in `skills/codemap/references/`.

## Conventions

- A map is code its author runs, so it is trusted. Links still land in pages other people open, so they must be `http(s)`.
- `maps/`, `out/` and `.cache/` are gitignored. Examples use made-up code only.
- `styles.css` keeps one rule per line. Edit it rule by rule; a cross-line regex can split a comment and swallow later rules.
- Comments are rare and short. Plain words in user-facing text, no em dashes.
