import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { KIND_IDS } from '../src/shapes.ts';
import type { Anchor, DataSample, Graph, GraphEdge, GraphNode, GraphScene, MapConfig, ModelScene, RepoInfo, ResolvedAnchor, Source } from '../src/types.ts';

const HOME = join(dirname(fileURLToPath(import.meta.url)), '..');
const CACHE = join(HOME, '.cache');
const KNOWN_KINDS = new Set<string>(KIND_IDS);

export type BuildOptions = {
  /** Leave out local folders, so the graph can be shared. */
  share?: boolean;
  /** Read every source from disk, ignoring refs. */
  workingTree?: boolean;
};

const git = (dir: string, ...args: string[]) => execFileSync('git', ['-C', dir, ...args], { stdio: ['ignore', 'pipe', 'pipe'] }).toString().trim();
const tryGit = (dir: string, ...args: string[]) => {
  try {
    return git(dir, ...args);
  } catch {
    return undefined;
  }
};
const isRepo = (dir: string) => tryGit(dir, 'rev-parse', '--git-dir') !== undefined;

/** A ref is read from git, never from the checkout, so a stale working tree cannot leak into the map. */
function snapshot(name: string, dir: string, ref: string): { dir: string; sha: string } {
  const sha = git(dir, 'rev-parse', `${ref}^{commit}`);
  const out = join(CACHE, `${name}@${sha.slice(0, 12)}`);
  if (!existsSync(join(out, '.done'))) {
    rmSync(out, { recursive: true, force: true });
    mkdirSync(out, { recursive: true });
    execFileSync('sh', ['-c', `git -C "$0" archive "$1" | tar -x -C "$2"`, dir, sha, out]);
    writeFileSync(join(out, '.done'), sha);
  }
  return { dir: out, sha };
}

const webUrl = (remote: string) =>
  remote
    .replace(/^git@([^:]+):/, 'https://$1/')
    .replace(/^ssh:\/\/git@([^/]+)\//, 'https://$1/')
    .replace(/\.git$/, '');

function openSource(name: string, src: Source, mapDir: string, opts: BuildOptions) {
  const path = resolve(mapDir, src.path);
  if (!existsSync(path)) throw new Error(`source ${name}: ${path} does not exist`);
  const repo = isRepo(path);
  const ref = opts.workingTree ? undefined : src.ref;
  if (ref && !repo) throw new Error(`source ${name}: ref ${ref} needs a git repository at ${path}`);
  const head = ref ? snapshot(name, path, ref) : { dir: path, sha: tryGit(path, 'rev-parse', 'HEAD') ?? 'local' };
  const origin = repo ? tryGit(path, 'remote', 'get-url', 'origin') : undefined;
  const remote = src.url ?? (origin && webUrl(origin));
  let base: { dir: string; sha: string; branch?: string } | undefined;
  if (src.base) {
    const bPath = resolve(mapDir, src.base.path ?? src.path);
    base = src.base.ref ? { ...snapshot(`${name}-base`, bPath, src.base.ref), branch: src.base.ref } : { dir: bPath, sha: tryGit(bPath, 'rev-parse', 'HEAD') ?? 'local' };
  }
  const info: RepoInfo = {
    sha: head.sha.slice(0, 9),
    url: remote,
    branch: ref ?? (repo ? tryGit(path, 'rev-parse', '--abbrev-ref', 'HEAD') : undefined),
    base: base && { sha: base.sha.slice(0, 9), branch: base.branch },
    local: !ref && !opts.share ? path : undefined,
  };
  return { head: head.dir, base: base?.dir, info };
}

export async function loadMap(mapDir: string): Promise<MapConfig> {
  const file = existsSync(join(mapDir, 'map.ts')) ? join(mapDir, 'map.ts') : mapDir;
  const mod = (await import(`${pathToFileURL(resolve(file)).href}?t=${Date.now()}`)) as { default: MapConfig };
  if (!mod.default?.system) throw new Error(`${file} must export default a map config (title, sources, system, areas)`);
  return mod.default;
}

/** Builds the graph the app reads. Every problem is collected, so one run lists them all. */
export async function buildGraph(mapDir: string, opts: BuildOptions = {}): Promise<{ graph: Graph; errors: string[]; warnings: string[] }> {
  const map = await loadMap(mapDir);
  const dir = existsSync(join(mapDir, 'map.ts')) ? mapDir : dirname(mapDir);
  const errors: string[] = [];
  const warnings: string[] = [];
  const sources = Object.fromEntries(Object.entries(map.sources).map(([name, s]) => [name, openSource(name, s, dir, opts)]));
  const files = new Map<string, string[] | null>();

  const lines = (a: Anchor) => {
    const [name, ...rest] = a.file.split('/');
    const src = sources[name];
    if (!src) return `unknown source "${name}" (sources: ${Object.keys(sources).join(', ')})`;
    const root = a.at === 'base' ? src.base : src.head;
    if (!root) return `anchor asks for the base, but source ${name} has no base`;
    const key = `${root}\0${rest.join('/')}`;
    if (!files.has(key)) {
      try {
        files.set(key, readFileSync(join(root, ...rest), 'utf8').split('\n'));
      } catch {
        files.set(key, null);
      }
    }
    return files.get(key) ?? `missing file ${a.file}${a.at === 'base' ? ' (base)' : ''}`;
  };

  const resolveAnchor = (a: Anchor | undefined, who: string): ResolvedAnchor | undefined => {
    if (!a) return undefined;
    const ls = lines(a);
    if (typeof ls === 'string') {
      errors.push(`${who}: ${ls}`);
      return undefined;
    }
    const hits = ls.flatMap((l, i) => (l.includes(a.find) ? [i + 1] : []));
    if (hits.length !== 1) {
      errors.push(`${who}: "${a.find}" found ${hits.length} times in ${a.file}${a.at === 'base' ? ' (base)' : ''}`);
      return undefined;
    }
    return a.at === 'base' ? { file: a.file, line: hits[0], at: 'base' } : { file: a.file, line: hits[0] };
  };

  const NEEDS: Record<string, string> = { table: 'columns', chat: 'messages', email: 'email', chart: 'series', files: 'files', http: 'http', sql: 'text', json: 'text', text: 'text', log: 'text' };
  const resolveSample = (smp: DataSample | undefined, who: string): DataSample<ResolvedAnchor> | undefined => {
    if (!smp) return undefined;
    for (const f of [smp.input, smp.output, smp.expected]) {
      if (!f) continue;
      if (!(f as Record<string, unknown>)[NEEDS[f.kind]]) errors.push(`${who}: sample "${f.title}" is ${f.kind} but has no ${NEEDS[f.kind]}`);
      f.rows?.forEach((r, i) => {
        if (f.columns && r.length !== f.columns.length) errors.push(`${who}: sample "${f.title}" row ${i + 1} has ${r.length} cells for ${f.columns.length} columns`);
      });
      for (const h of f.highlight ?? []) if (f.kind === 'table' && !f.columns?.includes(h)) errors.push(`${who}: sample "${f.title}" highlights unknown column ${h}`);
    }
    if (!smp.code) errors.push(`${who}: a sample needs a code anchor for where its shape comes from`);
    return { ...smp, code: resolveAnchor(smp.code, `${who} sample`) };
  };

  // Areas add blocks and journeys to the system floor, and bring their own deeper maps.
  const areas = map.areas ?? [];
  const system: ModelScene = { ...map.system, id: map.system.id || 'system', level: 'system', nodes: [...map.system.nodes], edges: [...map.system.edges], journeys: [...map.system.journeys] };
  const scenes: ModelScene[] = [system];
  for (const a of areas) {
    for (const n of a.nodes ?? []) {
      if (!n.id.startsWith(`${a.id}.`)) errors.push(`area ${a.id}: block ${n.id} must start with "${a.id}."`);
      system.nodes.push(n);
    }
    system.edges.push(...(a.edges ?? []));
    system.journeys.push(...a.journeys.map((j) => ({ ...j, area: a.id })));
    for (const sc of a.scenes ?? []) {
      if (!sc.id.startsWith(`${a.id}-`)) errors.push(`area ${a.id}: map ${sc.id} must start with "${a.id}-"`);
      scenes.push({ ...sc, area: a.id, journeys: sc.journeys.map((j) => ({ ...j, area: a.id })) });
    }
  }
  for (const j of system.journeys) if (!j.area && j.on?.[0]) j.area = system.journeys.find((p) => p.id === j.on![0])?.area;

  const out: GraphScene[] = scenes.map((s) => ({
    ...s,
    nodes: s.nodes.map((n): GraphNode => ({ ...n, anchor: resolveAnchor(n.anchor, `${s.id}/${n.id}`), sample: resolveSample(n.sample, `${s.id}/${n.id}`) })),
    edges: s.edges.map((e): GraphEdge => ({ ...e, anchor: resolveAnchor(e.anchor, `${s.id}/${e.from}->${e.to}`) })),
    journeys: s.journeys.map((j) => ({
      ...j,
      steps: j.steps.map((st, i) => ({ ...st, code: resolveAnchor(st.code, `${s.id}/${j.id}#${i + 1}`), sample: resolveSample(st.sample, `${s.id}/${j.id}#${i + 1}`) })),
    })),
  }));

  const sceneIds = new Set(out.map((s) => s.id));
  if (sceneIds.size !== out.length) errors.push('two maps share an id');
  for (const s of out) {
    const ids = new Set(s.nodes.map((n) => n.id));
    if (ids.size !== s.nodes.length) errors.push(`${s.id}: two blocks share an id`);
    for (const e of s.edges) if (!ids.has(e.from) || !ids.has(e.to)) errors.push(`${s.id}: edge ${e.from}->${e.to} names a missing block`);
    for (const n of s.nodes) {
      if (!KNOWN_KINDS.has(n.kind)) errors.push(`${s.id}/${n.id}: unknown kind "${n.kind}" (kinds: ${KIND_IDS.join(', ')})`);
      if (n.dive && !sceneIds.has(n.dive)) errors.push(`${s.id}/${n.id}: dive target ${n.dive} is not a map`);
      if (n.change && n.hidden) warnings.push(`${s.id}/${n.id}: a changed block is hidden, so the change list cannot show it`);
      if (n.change && !map.change) warnings.push(`${s.id}/${n.id}: marked as ${n.change}, but the map has no change info`);
    }
    for (const j of s.journeys) {
      if (!j.steps.length) errors.push(`${s.id}/${j.id}: a journey needs at least one step`);
      if (j.fix && !s.journeys.some((o) => o.id === j.fix)) errors.push(`${s.id}/${j.id}: fix ${j.fix} is not a journey`);
      for (const parent of j.on ?? []) if (!s.journeys.some((o) => o.id === parent && (o.kind ?? 'path') === 'path')) errors.push(`${s.id}/${j.id}: on ${parent} is not a path journey`);
      if ((j.kind === 'problem' || j.kind === 'fix') && !j.on?.length) errors.push(`${s.id}/${j.id}: a case must say which journeys it happens on`);
      if (j.pair) {
        const other = s.journeys.find((o) => o.id === j.pair);
        if (!other) errors.push(`${s.id}/${j.id}: pair ${j.pair} is not a journey on this map`);
        else if (other.pair !== j.id || !j.version || !other.version || other.version === j.version) errors.push(`${s.id}/${j.id}: pair ${j.pair} must point back, with one 'before' and one 'after'`);
      }
      j.steps.forEach((st, i) => {
        const named = [st.id, ...Object.keys({ ...st.state, ...st.fill, ...st.badges, ...st.move, ...st.crowd }), ...(st.show ?? []), ...(st.hide ?? []), ...(st.flows ?? []).flatMap((f) => [f.from, f.to])];
        for (const id of named) if (!ids.has(id)) errors.push(`${s.id}/${j.id}#${i + 1}: names missing block ${id}`);
      });
    }
  }

  // Links land in shared pages, so only web addresses are allowed.
  const web = (url: string | undefined, who: string) => url && !/^https?:\/\//i.test(url) && errors.push(`${who}: ${url} must start with http:// or https://`);
  web(map.change?.url, 'change.url');
  for (const [name, s] of Object.entries(map.sources)) web(s.url, `sources.${name}.url`);

  const graph: Graph = {
    title: map.title,
    generatedAt: new Date().toISOString(),
    areas: areas.map(({ id, title, blurb }) => ({ id, title, blurb })),
    repos: Object.fromEntries(Object.entries(sources).map(([name, s]) => [name, s.info])),
    change: map.change,
    scenes: out,
  };
  return { graph, errors, warnings };
}
