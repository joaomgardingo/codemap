---
name: codemap
description: Build an animated code map of a codebase or a pull request, every claim anchored to a line of code. Use when asked to map, visualize or explain how a system or feature works end to end, to show what a PR or merge request changes (for its description or a review), or to make a visual for a presentation about code.
---

# codemap

A code map is an isometric canvas of blocks (services, tables, queues, people) with **journeys** that play step by step: packets travel between blocks, a story card says what happens, and example data flows in and out. **Cases** show what can go wrong and how the code handles it. In PR mode, blocks and links carry new/changed/removed marks and each journey has a Before and an After version.

The map is only worth anything if it is true. Every block, step and sample points at a line of code through an **anchor** (`{ file, find }`, an exact substring found once). The build fails when an anchor stops matching, so a map cannot silently drift from the code.

## Where things live

- **Engine**: the repository two folders above this skill (`<skill dir>/../..`). Call it `$CODEMAP`. Run `npm install` there once.
- **Your maps**: `$CODEMAP/maps/<name>/map.ts`. `maps/` is gitignored, so private code knowledge never reaches the engine repo. Put large maps in several files next to `map.ts` and import them.
- **Reference map**: `$CODEMAP/examples/bookshop/map.ts`. Read it before writing your first map: it uses every feature, PR mode included.
- **Types**: `$CODEMAP/src/types.ts` is the model's single source of truth (`MapConfig`, `Area`, `Journey`, `JourneyStep`, `DataSample`, `Frame`).

## Steps

1. **Pick the branch.** A whole codebase or a feature → *repo map*. A pull request, GitLab merge request or diff → *PR map*: read [`references/pr-mode.md`](references/pr-mode.md) now, it changes steps 2 to 4.
2. **Read the code before drawing anything.** Trace each journey end to end through the real files: entry point, every hop, every store it touches, every error branch. Done when you can name the file and line for every hop you will draw.
3. **Write the map** in `maps/<name>/map.ts` following [`references/authoring.md`](references/authoring.md). Sources point at the checkouts (`path`, and `ref: 'origin/main'` to read the main branch instead of whatever is checked out). Done when the map has: the blocks the journeys need, 1 to 6 path journeys, 2 to 4 cases per path where the code has real failure handling or real gaps, and a sample on every step where data changes shape.
4. **Check.** `npm run check -- maps/<name>` from `$CODEMAP`. Fix every problem it lists; a problem means a claim no longer matches the code. Done when it exits 0. Then `npm run typecheck`.
5. **Look at it.** `npm run dev -- maps/<name>` serves http://localhost:4320 and rebuilds on save. Play every journey once with a browser tool: does the canvas show what each sentence says, does each sample read top to bottom? Check at 1920x1080 and at 390x844.
6. **Share.** `npm run share -- maps/<name>` writes `out/<name>/`: `share.html` (entry page without a document skeleton), hashed `assets/*`, `graph.json`. With an Artifact tool, publish `share.html` with those files in its `files` map; republish the same path to keep the URL, and pass `null` for the old hashed asset names. Without one, serve `out/<name>/` from any static server.
7. **Report** the link, what the map covers, and anything you left out because you could not verify it.

## Rules that hold on every branch

- **Facts come from code you read.** Numbers (retries, timeouts, limits) and names (tables, fields, events) come from the anchored line. If you cannot verify something, leave it out; a smaller true map beats a bigger plausible one.
- **Gaps are findings.** A swallowed error, a missing retry, a silent drop: draw it as a `problem` case and say what the user sees.
- **Plain words for a product reader.** Short sentences, active voice. Say what the person sees before how the code does it. Engineer detail goes in `tech`, which only the Engineer lens shows.
- **The canvas shows what the sentence says.** "Five people open it" is a crowd of five; "the third retry" is a badge.
