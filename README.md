# codemap

**An animated map of how your code actually works, and what every pull request changes.**

![Left: the usual picture of a system, a pile of stale diagrams, sticky notes and a long diff. Right: the same checkout in codemap, a request moving through the map with the retry log and the paid order row](docs/media/intro.jpg)

**[Open the live demo →](https://joaomgardingo.github.io/codemap/)**

## Why

Architecture diagrams go stale the week they are drawn, and a diff shows lines, not behavior. codemap keeps the picture honest:

- **Stories, not boxes.** Play a journey step by step and watch the request move, with real-looking data at each hop.
- **Failures are first class.** Each journey lists what can go wrong, and how the code handles it, or does not.
- **PR mode.** Flip any journey between Before and After a pull request, on the same step.
- **Anchored to code.** Every claim points at a line of code. When the code changes and the map does not, `npm run check` fails.
- **Readable by anyone.** A Product view in plain words, an Engineer view with file links.

See every feature in pictures in the [tour](docs/tour.md).

## Quick start

Needs Node 23.6 or newer (it runs TypeScript directly, no build step).

```sh
git clone https://github.com/joaomgardingo/codemap
cd codemap
npm install
npm run dev -- examples/bookshop
```

Open http://localhost:4320 and press **Play**.

## Map your code with an agent

codemap is built to be driven by a coding agent (Claude Code, Codex, Cursor, or any agent that can run commands). Install the skill, then ask for "map how checkout works" or "map PR #42":

```sh
npx skills add joaomgardingo/codemap          # the skill clones the engine on first use
```

Or paste a prompt:

```text
Map how this repository works with codemap (https://github.com/joaomgardingo/codemap).
If ~/.codemap does not exist, clone it there and run npm install. Then read
~/.codemap/skills/codemap/SKILL.md and follow it step by step.
Focus on: <the feature or flow, for example "checkout, from cart to receipt">.
When `npm run check` passes, give me the local URL and what you left out.
```

```text
Use codemap (https://github.com/joaomgardingo/codemap) to show what <PR link> changes.
If ~/.codemap does not exist, clone it there and run npm install. Then read
~/.codemap/skills/codemap/SKILL.md and references/pr-mode.md, and follow them.
Give me the link and one line I can paste into the PR description.
```

The skill makes the agent read the code before drawing, anchor every claim, run `npm run check` until it passes, look at the result in a browser, and report what it could not verify.

## Docs

- [Tour](docs/tour.md): every feature, with screenshots.
- [How it works](docs/how-it-works.md): the map file, anchors and checks, commands, PR maps, sharing.
- [Authoring guide](skills/codemap/references/authoring.md): every field and all 44 block kinds.
- [PR mode guide](skills/codemap/references/pr-mode.md).
- [AGENTS.md](AGENTS.md): working on codemap itself.

## License

[MIT](LICENSE)
