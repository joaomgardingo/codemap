export type Kind =
  | 'person'
  | 'client'
  | 'app'
  | 'browser'
  | 'mobile'
  | 'terminal'
  | 'server'
  | 'worker'
  | 'fn'
  | 'gateway'
  | 'orchestrator'
  | 'workflow'
  | 'activity'
  | 'transform'
  | 'scheduler'
  | 'queue'
  | 'stream'
  | 'email'
  | 'sms'
  | 'push'
  | 'sqldb'
  | 'table'
  | 'keytable'
  | 'docstore'
  | 'cache'
  | 'bucket'
  | 'search'
  | 'warehouse'
  | 'analytics'
  | 'payments'
  | 'invoice'
  | 'auth'
  | 'identity'
  | 'vault'
  | 'external'
  | 'cloud'
  | 'ai'
  | 'cdn'
  | 'dns'
  | 'monitor'
  | 'flags'
  | 'maps'
  | 'parcel'
  | 'calendar';

export type EdgeKind = 'request' | 'data' | 'config' | 'starts' | 'tasks' | 'touch';

export type Cell = string | number | boolean | null;

/** One side of a data sample: a table, a query, a message or a file. */
export type Frame = {
  title: string;
  kind: 'table' | 'sql' | 'json' | 'text' | 'chat' | 'email' | 'chart' | 'files' | 'http' | 'log';
  columns?: string[];
  rows?: Cell[][];
  /** Columns that are new or changed compared with the input, drawn highlighted. */
  highlight?: string[];
  /** Body for sql, json, text and log frames (one log line per text line). */
  text?: string;
  /** chat: a conversation, e.g. a person asking an assistant, or a Slack thread. */
  messages?: { from: 'person' | 'assistant' | 'tool' | 'system' | string; text: string }[];
  /** email: what lands in the inbox. */
  email?: { from?: string; to?: string; subject: string; body: string };
  /** chart: bars, for amounts people would see on a report. */
  series?: { label: string; value: number }[];
  unit?: string;
  /** files: an export or a bucket listing. */
  files?: { name: string; size?: string; note?: string }[];
  /** http: one request or response. */
  http?: { method?: string; url?: string; status?: number; headers?: Record<string, string>; body?: string };
};

/**
 * What a step does to data, shown animated: input flows into output.
 * Column, field and table names must come from code (anchor); values are examples and are labelled so.
 */
export type DataSample<A = Anchor> = {
  caption: string;
  input?: Frame;
  output?: Frame;
  /** Counterexample: what you would expect, shown next to the output (what actually happens). */
  expected?: Frame;
  /** Where the shape (columns, SQL, fields) is defined. */
  code?: A;
};

/**
 * A line of code, found by an exact substring that appears once in the file.
 * `file` starts with a source name from the map config (`shop/src/cart.ts`).
 * `at: 'base'` reads the code before the change (PR mode); the default is the head.
 */
export type Anchor = { file: string; find: string; at?: 'base' };
export type ResolvedAnchor = { file: string; line: number; at?: 'base' };

/** PR mode: what a change does to a block or a link. */
export type Change = 'added' | 'changed' | 'removed';

export type ModelNode = {
  id: string;
  kind: Kind;
  title: string;
  short: string;
  /** Plain language, for anyone. */
  plain: string;
  /** Engineer detail, shown only in the Engineer lens. */
  tech?: string;
  facts?: string[];
  anchor?: Anchor;
  at: [u: number, v: number];
  size?: number;
  dive?: string;
  /** Only drawn while a beat shows it. */
  hidden?: boolean;
  sample?: DataSample;
  change?: Change;
  /** One plain sentence: what the change does to this block. */
  changeNote?: string;
};

export type ModelEdge = { from: string; to: string; kind: EdgeKind; anchor?: Anchor; change?: Change };

export type NodeState = 'ok' | 'busy' | 'slow' | 'fail' | 'down';
export type Fate = 'ok' | 'fail' | 'held' | 'retry' | 'drop';
export type Tone = 'good' | 'bad' | 'warn' | 'info';
export type FlowKind = 'data' | 'req' | 'res' | 'task' | 'cfg';

/** Moving dots for one beat. Fate decides how each dot ends. */
export type Flow = { from: string; to: string; kind?: FlowKind; fate?: Fate; rate?: number };

/**
 * One beat of a journey or case. Effects build on the beats before it:
 * set a state back to 'ok', or a badge to '', to clear it.
 */
export type JourneyStep<A = Anchor> = {
  id: string;
  say: string;
  /** Why this happens, in plain words. */
  why?: string;
  /** The code that handles it, or the place where it is not handled. */
  code?: A;
  tone?: Tone;
  state?: Record<string, NodeState>;
  /** 0..1, drawn as a gauge beside the block. */
  fill?: Record<string, number>;
  badges?: Record<string, { text: string; tone: Tone }>;
  flows?: Flow[];
  show?: string[];
  hide?: string[];
  move?: Record<string, [number, number]>;
  /** A crowd of people (or clients) at a block, e.g. { person: 5 } for five people. Builds on earlier beats. */
  crowd?: Record<string, number>;
  hud?: { label: string; value: string; tone?: Tone }[];
  sample?: DataSample<A>;
};

export type JourneyKind = 'path' | 'problem' | 'fix';

/** A product area groups journeys, cases, extra blocks and workflows. One file per area in model/areas. */
export type Area = {
  id: string;
  title: string;
  /** One plain sentence: what this area does for the customer. */
  blurb: string;
  /** Extra System-floor blocks. Mark them hidden: true so they only appear while a journey shows them. Prefix ids with `${area.id}.`. */
  nodes?: ModelNode[];
  edges?: ModelEdge[];
  /** Paths and their cases, played on the System floor. */
  journeys: Journey[];
  /** Deeper maps for this area (pipelines, one service inside). Ids start with `${area.id}-`. */
  scenes?: ModelScene[];
};

export type Journey<A = Anchor> = {
  id: string;
  title: string;
  /** Who starts it, in plain words. */
  trigger: string;
  kind?: JourneyKind;
  /** A problem case can point at the journey that shows the fix. */
  fix?: string;
  /** Problem and fix cases list the journeys they happen on. */
  on?: string[];
  /** Set by the build from the area. */
  area?: string;
  /** PR mode: this journey shows the behaviour before or after the change. Without a pair, 'before' reads as removed by the change and 'after' as added. */
  version?: 'before' | 'after';
  /** PR mode: the id of the same journey in the other version; the Before/After switch flips between them. A problem whose `fix` is a fix case pairs with it implicitly. */
  pair?: string;
  steps: JourneyStep<A>[];
};

export type ModelScene = {
  id: string;
  level: Level;
  area?: string;
  title: string;
  subtitle: string;
  nodes: ModelNode[];
  edges: ModelEdge[];
  journeys: Journey[];
};

export type Level = 'system' | 'pipeline' | 'workflow';

export type GraphNode = Omit<ModelNode, 'anchor' | 'sample'> & {
  anchor?: ResolvedAnchor;
  sample?: DataSample<ResolvedAnchor>;
};
export type GraphEdge = Omit<ModelEdge, 'anchor'> & { anchor?: ResolvedAnchor };
export type GraphJourney = Journey<ResolvedAnchor>;
export type GraphStep = JourneyStep<ResolvedAnchor>;
export type GraphScene = Omit<ModelScene, 'nodes' | 'edges' | 'journeys'> & { nodes: GraphNode[]; edges: GraphEdge[]; journeys: GraphJourney[]; workflow?: string };

export type Source = {
  /** A folder, or a git repository, relative to the map file. */
  path: string;
  /** Git ref to read (`origin/main`). Leave out to read the files as they are on disk. */
  ref?: string;
  /** PR mode: the code before the change, for anchors with `at: 'base'`. */
  base?: { path?: string; ref?: string };
  /** Web URL of the repository, when git cannot tell (no `origin` remote). */
  url?: string;
};

/** PR mode: the change this map explains. */
export type ChangeInfo = { title: string; url?: string; summary?: string };

/** What a map file exports as default. */
export type MapConfig = {
  title: string;
  sources: Record<string, Source>;
  /** The top floor: every block the journeys can use. */
  system: Omit<ModelScene, 'level'>;
  areas?: Area[];
  change?: ChangeInfo;
};

export type RepoInfo = {
  sha: string;
  url?: string;
  branch?: string;
  base?: { sha: string; branch?: string };
  /** Absolute folder the head was read from, for editor links. Left out of shared builds and git-ref reads. */
  local?: string;
};

export type Graph = {
  title: string;
  generatedAt: string;
  areas: { id: string; title: string; blurb: string }[];
  repos: Record<string, RepoInfo>;
  change?: ChangeInfo;
  scenes: GraphScene[];
};
