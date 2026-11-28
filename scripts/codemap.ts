import { mkdirSync, readFileSync, watch, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildGraph } from './graph.ts';

const HOME = join(dirname(fileURLToPath(import.meta.url)), '..');
const USAGE = `Usage: npm run <dev|check|share> -- <map folder> [--working-tree] [--out <folder>]

  dev     Build the graph and open the app on http://localhost:4320. Rebuilds when the map changes.
  check   Check every anchor, sample and reference. Exit code 1 on any problem.
  share   Build a self-contained page in out/<map>/ (or --out) for publishing.`;

const [cmd, mapArg, ...rest] = process.argv.slice(2);
if (!cmd || !mapArg || !['dev', 'check', 'share'].includes(cmd)) {
  console.error(USAGE);
  process.exit(2);
}
const mapDir = resolve(mapArg);
const flag = (name: string) => rest.includes(name);
const option = (name: string) => {
  const i = rest.indexOf(name);
  return i >= 0 ? rest[i + 1] : undefined;
};

async function graphOrDie(share: boolean, exitOnError: boolean) {
  const { graph, errors, warnings } = await buildGraph(mapDir, { share, workingTree: flag('--working-tree') });
  for (const w of warnings) console.warn(`warning: ${w}`);
  if (errors.length) {
    console.error(`${errors.length} problem${errors.length === 1 ? '' : 's'}: the map no longer matches the code:\n  ${errors.join('\n  ')}`);
    if (exitOnError) process.exit(1);
  }
  const blocks = graph.scenes.reduce((n, s) => n + s.nodes.length, 0);
  const journeys = graph.scenes.reduce((n, s) => n + s.journeys.length, 0);
  console.log(`${graph.title}: ${graph.scenes.length} maps, ${blocks} blocks, ${journeys} journeys and cases`);
  return { graph, ok: !errors.length };
}

if (cmd === 'check') {
  await graphOrDie(false, true);
} else if (cmd === 'dev') {
  const { createServer } = await import('vite');
  const write = async () => {
    const { graph } = await graphOrDie(false, false);
    mkdirSync(join(HOME, 'public'), { recursive: true });
    writeFileSync(join(HOME, 'public', 'graph.json'), JSON.stringify(graph));
  };
  await write();
  const server = await createServer({ root: HOME, configFile: join(HOME, 'vite.config.ts') });
  await server.listen();
  server.printUrls();
  let timer: NodeJS.Timeout | undefined;
  watch(mapDir, { recursive: true }, () => {
    clearTimeout(timer);
    timer = setTimeout(async () => {
      try {
        await write();
        server.ws.send({ type: 'full-reload' });
      } catch (e) {
        console.error((e as Error).message);
      }
    }, 200);
  });
} else {
  const { graph } = await graphOrDie(true, true);
  const out = resolve(option('--out') ?? join(HOME, 'out', basename(mapDir)));
  const { build } = await import('vite');
  await build({ root: HOME, configFile: join(HOME, 'vite.config.ts'), logLevel: 'warn', build: { outDir: out, emptyOutDir: true } });
  writeFileSync(join(out, 'graph.json'), JSON.stringify(graph));
  // The artifact host adds the document skeleton, so the entry page carries only what goes inside it.
  const html = readFileSync(join(out, 'index.html'), 'utf8');
  const css = [...html.matchAll(/href="\.\/(assets\/[^"]+\.css)"/g)].map((m) => m[1]);
  const js = [...html.matchAll(/src="\.\/(assets\/[^"]+\.js)"/g)].map((m) => m[1]);
  const fonts = 'https://fonts.googleapis.com/css2?family=Geist:wght@400..700&family=Geist+Mono:wght@400..600&display=swap';
  writeFileSync(
    join(out, 'share.html'),
    [
      `<title>${graph.title.replace(/[<&]/g, '')}</title>`,
      // Set the theme before the first paint so dark readers see no light flash.
      `<script>${html.match(/<script>([\s\S]*?)<\/script>/)?.[1].trim() ?? ''}</script>`,
      '<link rel="preconnect" href="https://fonts.googleapis.com" />',
      `<link href="${fonts}" rel="stylesheet" />`,
      ...css.map((c) => `<link rel="stylesheet" href="${c}" />`),
      '<div id="root"></div>',
      ...js.map((j) => `<script type="module" src="${j}"></script>`),
      '',
    ].join('\n'),
  );
  console.log(`\nShare build in ${out}\n  entry: share.html\n  files: ${[...css, ...js, 'graph.json'].join(', ')}\nOpen ${join(out, 'index.html')} through any static server to check it.`);
}
