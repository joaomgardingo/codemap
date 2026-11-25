# PR mode

A PR map answers one question for a reviewer, or for someone reading the PR description: **what does this change do to the running system?** It is a small map of the part the change touches, not a map of the whole codebase. Everything here applies to GitLab merge requests too.

## Get both sides of the code

1. Fetch the PR branch and its target: `git fetch origin <head-branch> <target-branch>`. For a GitHub PR from a fork, `gh pr checkout <number>` or fetch `pull/<number>/head`.
2. The base is the merge base, not the tip of the target: `git merge-base origin/<target> <head ref>`.
3. In the map: `sources: { app: { path: '<repo>', ref: '<head ref>', base: { ref: '<merge-base sha>' } } }`. Anchors read the head by default; add `at: 'base'` to read the code before the change.
4. Read the whole diff (`git diff <merge-base> <head ref>`), then every caller of what changed. Done when you can say, for each changed file, which journey it changes and how.

## What to draw

- **Only the blocks the change touches**, plus the one or two neighbours that make the journey readable. 4 to 10 blocks.
- **Change marks**: `change: 'added' | 'changed' | 'removed'` on blocks and edges, `changeNote` (one plain sentence: what the change does to this block) on blocks. Removed blocks stay on the canvas, faded, so the reader sees what went away. Keep changed blocks visible (not `hidden`), so the change list can show them.
- **`change` on the map**: `{ title, url, summary }`. The title is the PR title, the url the PR link, the summary one or two sentences on what the user gets.
- **Before/After pairs**: for each behaviour the change alters, write the journey twice: `version: 'before'` with base anchors, `version: 'after'` with head anchors, and `pair` pointing at each other. The stepper switches between them on the same step. Keep step order parallel where the behaviour allows, so switching lands on the matching step. Every journey shows the switch: without a pair, its missing side is disabled, and it reads as the same on both sides (no `version`), removed by the change (`version: 'before'`) or added by it (`version: 'after'`). A `problem` whose `fix` is a `fix` case pairs with it, problem before and fix after, unless either declares `pair`.
- **Cases** carry the change's real point: the failure the PR fixes (`problem` on the before path, with `fix` pointing at the `fix` case on the after path), and any new gap the PR opens (a `problem` on the after path). Use `expected` counterexamples to show the bug the PR fixes.
- **Samples** show data that differs between before and after: the row that used to stay `pending` and now becomes `failed`, the request that gains a field.

## Done

- `npm run check` exits 0, with base and head anchors both resolving.
- Every changed file in the diff is either on the map or listed in your report as left out, with the reason.
- Your report gives the link and one line for the PR description, for example: `Code map of this change (before/after, failure cases): <link>`.
