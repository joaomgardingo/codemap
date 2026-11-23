# codemap

An animated, isometric map of how a codebase works. You describe blocks, journeys and failure cases; every claim points at a line of code, and the build fails when the code stops saying it.

- **Journeys** play step by step: packets travel between blocks, a story card says what happens, example data flows in and out.
- **Cases** show what can go wrong on a journey and how the code handles it, with "what you would expect" next to "what actually happens".
- **MR mode** marks blocks and links as new, changed or removed, and switches each journey between Before and After.
- **Lenses**: Product hides code; Engineer adds file links and technical notes.
- Works on a phone: drawer navigation, a details sheet, pinch to zoom.

## Try it

Needs Node 23.6 or newer (it runs TypeScript directly).

```sh
npm install
npm run dev -- examples/bookshop     # http://localhost:4320
```

## Make your own

```sh
mkdir -p maps/my-app                  # maps/ is gitignored
cp examples/bookshop/map.ts maps/my-app/map.ts
npm run dev -- maps/my-app            # rebuilds on save
npm run check -- maps/my-app          # every anchor, sample and reference, exit 1 on problems
npm run share -- maps/my-app          # self-contained page in out/my-app/
```

Writing guide: [`skills/codemap/references/authoring.md`](skills/codemap/references/authoring.md). MR maps: [`skills/codemap/references/mr-mode.md`](skills/codemap/references/mr-mode.md).

## As an agent skill

`skills/codemap/` is a skill that teaches an agent to read a codebase or a merge request, write the map, check it and share it. Link it into your agent's skills folder:

```sh
ln -s "$PWD/skills/codemap" ~/.claude/skills/codemap
```
