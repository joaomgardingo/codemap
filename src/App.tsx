import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AssetDefs, KINDS, KindSwatch } from './Assets.tsx';
import { Icon, type IconName } from './Icon.tsx';
import { Palette, type Target } from './Palette.tsx';
import { settle } from './beats.ts';
import { SampleView } from './Sample.tsx';
import { Scene } from './Scene.tsx';
import { Tooltips } from './Tooltip.tsx';
import type { Frame, Graph, GraphJourney, GraphNode, GraphScene, Kind, ResolvedAnchor } from './types.ts';

type Lens = 'product' | 'engineer';
type Theme = 'light' | 'dark';
/**
 * How long autoplay stays on a beat: long enough to read the sentence, watch the packets travel,
 * and let the example play row by row with a pause to look at the result.
 */
function beatMs(say: string, sample: { input?: Frame; output?: Frame; expected?: Frame } | undefined, moving: 'hop' | 'flows' | 'none') {
  const read = 1400 + say.split(/\s+/).length * 280;
  const travel = moving === 'hop' ? 1600 : moving === 'flows' ? 2600 : 800;
  const size = (f?: Frame) => (f ? Math.min(6, f.rows?.length ?? f.messages?.length ?? f.series?.length ?? f.files?.length ?? (f.text ?? f.http?.body ?? '').split('\n').length / 3 ?? 2) : 0);
  const data = sample ? 1100 + (size(sample.input) + size(sample.output) + size(sample.expected)) * 320 + (sample.expected ? 600 : 0) + 3000 : 0;
  return Math.round(Math.max(4200, read + travel * 0.5, travel + data));
}

/** In workflow scenes, shapes stand for what a step does, not for a product. */
const STEP_KIND_LABEL: Partial<Record<Kind, string>> = {
  activity: 'Reads data',
  transform: 'Builds or changes data',
  external: 'Calls out (email, Slack, API)',
  docstore: 'Records a status',
  auth: 'Checks or validates',
  bucket: 'Cleans up',
  workflow: 'Child workflow',
};
const kindLabel = (k: Kind, scene: GraphScene) => (scene.level === 'workflow' ? (STEP_KIND_LABEL[k] ?? KINDS[k].label) : KINDS[k].label);

/** "SendHTMLReceiptWorkflow" -> "Send HTML receipt". */
export const humanize = (name: string) =>
  name
    .replace(/(Activity|Workflow)?(V\d+)?$/, '')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .replace(/ ([A-Z][a-z])/g, (m) => m.toLowerCase());

const RAIL_LIMITS = [200, 520] as const;
const PANEL_LIMITS = [300, 760] as const;
function readWidth(key: string): number | undefined {
  try {
    const v = Number(localStorage.getItem(key));
    return v > 0 ? v : undefined;
  } catch {
    return undefined;
  }
}

/** A thin grab zone on a sidebar edge. Drag to resize, double-click to reset. */
function Resizer({ side, onWidth, onReset }: { side: 'rail' | 'panel'; onWidth: (w: number) => void; onReset: () => void }) {
  const [drag, setDrag] = useState(false);
  return (
    <div
      className={`resizer resizer-${side}${drag ? ' active' : ''}`}
      role="separator"
      aria-orientation="vertical"
      aria-label={side === 'rail' ? 'Resize navigation' : 'Resize details'}
      data-tip={"Drag to resize.\nDouble-click to reset."}
      onDoubleClick={onReset}
      onPointerDown={(e) => {
        e.preventDefault();
        setDrag(true);
        // Window listeners keep the drag alive however fast the pointer moves or re-renders happen.
        const move = (ev: PointerEvent) => onWidth(side === 'rail' ? ev.clientX : window.innerWidth - ev.clientX);
        const up = () => {
          setDrag(false);
          window.removeEventListener('pointermove', move);
          window.removeEventListener('pointerup', up);
          document.body.classList.remove('resizing');
        };
        window.addEventListener('pointermove', move);
        window.addEventListener('pointerup', up);
        document.body.classList.add('resizing');
      }}
    >
      <span className="grip" aria-hidden="true" />
    </div>
  );
}

function readLens(): Lens {
  try {
    return localStorage.getItem('lens') === 'engineer' ? 'engineer' : 'product';
  } catch {
    return 'product';
  }
}

const hostOf = (url: string) => (url.includes('github') ? 'GitHub' : url.includes('gitlab') ? 'GitLab' : 'the web');
/** GitHub and GitLab use different paths for the same page. */
const webPath = (url: string, what: 'blob' | 'commit') => `${url}${url.includes('github') ? '' : '/-'}/${what}`;
export const AREA_COLORS = ['#f8c4ab', '#f0bcd5', '#fbd383', '#f7b2a6', '#b9e2af', '#d9c6f7', '#e8df9c', '#a9deea', '#c9d3f5', '#f3c9a1'];

function sourceLinks(graph: Graph, a: ResolvedAnchor) {
  const [repo, ...rest] = a.file.split('/');
  const r = graph.repos[repo];
  const sha = a.at === 'base' ? r?.base?.sha : r?.sha;
  return {
    editor: r?.local && a.at !== 'base' ? `vscode://file/${r.local}/${rest.join('/')}:${a.line}` : undefined,
    web: r?.url && sha ? `${webPath(r.url, 'blob')}/${sha}/${rest.join('/')}#L${a.line}` : undefined,
    host: r?.url ? hostOf(r.url) : undefined,
  };
}

function CodeRow({ graph, anchor, label }: { graph: Graph; anchor: ResolvedAnchor; label: string }) {
  const l = sourceLinks(graph, anchor);
  return (
    <div className="code">
      <span className="code-label">
        {label}
        {anchor.at === 'base' && <span className="before-tag">before the change</span>}
      </span>
      <div className="code-row">
        <Icon name="code" size={15} />
        <code data-tip={`${anchor.file}:${anchor.line}`} data-tip-truncated>
          {anchor.file}:{anchor.line}
        </code>
        {l.editor && (
          <a className="icon-b sm" href={l.editor} aria-label="Open in editor" data-tip="Open in editor">
            <Icon name="editor" size={16} />
          </a>
        )}
        {l.web && (
          <a className="icon-b sm" href={l.web} target="_blank" rel="noreferrer" aria-label={`Open on ${l.host}`} data-tip={`Open on ${l.host}`}>
            <Icon name="external" size={16} />
          </a>
        )}
      </div>
    </div>
  );
}

/** What kind of journey this is, in the words and icon the whole app uses. */
const JOURNEY_KIND: Record<'path' | 'problem' | 'fix', { label: string; icon: IconName }> = {
  path: { label: 'Journey', icon: 'route' },
  problem: { label: 'What can go wrong', icon: 'alert' },
  fix: { label: 'How it is handled', icon: 'shieldCheck' },
};

function readTheme(): Theme {
  try {
    const t = localStorage.getItem('theme');
    if (t === 'dark' || t === 'light') return t;
  } catch {
    /* private window */
  }
  return typeof matchMedia !== 'undefined' && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

const isPath = (j: GraphJourney) => !j.kind || j.kind === 'path';

/** The other version of a journey: its `pair`, or in PR mode the one fix a problem points at when neither declares a pair. */
function otherVersion(j: GraphJourney | undefined, journeys: GraphJourney[], pr: boolean): GraphJourney | undefined {
  if (!j) return undefined;
  if (j.pair) return journeys.find((o) => o.id === j.pair);
  if (!pr || (j.kind !== 'problem' && j.kind !== 'fix')) return undefined;
  const fixId = j.kind === 'problem' ? j.fix : j.id;
  const fix = journeys.find((o) => o.id === fixId && o.kind === 'fix' && !o.pair);
  const problems = journeys.filter((o) => o.kind === 'problem' && o.fix === fixId && !o.pair);
  if (!fix || problems.length !== 1) return undefined;
  return j.kind === 'problem' ? fix : problems[0];
}
/** An implicit pair reads as problem before, fix after. */
const sideOf = (j: GraphJourney, paired: boolean) => j.version ?? (paired ? (j.kind === 'problem' ? 'before' : 'after') : undefined);
const CHANGE_MARK = { added: 'plus', changed: 'diamond', removed: 'minus' } as const;
const CHANGE_SIGN = { added: '+', changed: '~', removed: '−' } as const;
const CHANGE_LABEL = { added: 'New in this change', changed: 'Changed by this change', removed: 'Removed by this change' } as const;

const PHONE = '(max-width: 760px)';
function usePhone() {
  const [phone, setPhone] = useState(() => typeof matchMedia !== 'undefined' && matchMedia(PHONE).matches);
  useEffect(() => {
    const m = matchMedia(PHONE);
    const on = () => setPhone(m.matches);
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, []);
  return phone;
}

export function App({ graph }: { graph: Graph }) {
  const system = graph.scenes[0];
  const [sceneId, setSceneId] = useState(system.id);
  const [sel, setSel] = useState(system.journeys[0]?.steps[0].id ?? system.nodes[0].id);
  const [lens, setLens] = useState<Lens>(readLens);
  const [journeyId, setJourneyId] = useState<string | undefined>(system.journeys[0]?.id);
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [exiting, setExiting] = useState<string>();
  const [lastPath, setLastPath] = useState<string | undefined>(system.journeys[0]?.id);
  const [areaId, setAreaId] = useState<string | undefined>(system.journeys[0]?.area);
  const [theme, setTheme] = useState<Theme>(readTheme);
  const [railOpen, setRailOpen] = useState(() => typeof window === 'undefined' || window.innerWidth >= 1440);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const phone = usePhone();
  const [sheetOpen, setSheetOpen] = useState(false);
  const storyRef = useRef<HTMLDivElement>(null);
  const [storyMin, setStoryMin] = useState(() => {
    try {
      return localStorage.getItem('story-min') === '1';
    } catch {
      return false;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem('story-min', storyMin ? '1' : '0');
    } catch {
      /* private window: the choice resets */
    }
  }, [storyMin]);
  const [storyH, setStoryH] = useState(0);
  useLayoutEffect(() => {
    const el = storyRef.current;
    if (!el) {
      setStoryH(0);
      return;
    }
    const ro = new ResizeObserver(() => setStoryH(el.offsetHeight));
    ro.observe(el);
    setStoryH(el.offsetHeight);
    return () => ro.disconnect();
  }, [journeyId, step, sel, sceneId, storyMin]);
  const [railW, setRailW] = useState(() => readWidth('rail-w'));
  const [panelW, setPanelW] = useState(() => readWidth('panel-w'));
  const saveWidth = (key: string, w: number | undefined) => {
    try {
      if (w) localStorage.setItem(key, String(Math.round(w)));
      else localStorage.removeItem(key);
    } catch {
      /* private window: widths reset next time */
    }
  };
  useEffect(() => saveWidth('rail-w', railW), [railW]);
  useEffect(() => saveWidth('panel-w', panelW), [panelW]);

  const scene = graph.scenes.find((s) => s.id === sceneId)!;
  const journey = scene.journeys.find((j) => j.id === journeyId);
  // Keep room for the tallest story card seen on this journey, so the map does not bounce between steps.
  const reserve = useRef({ key: '', h: 0 });
  const reserveKey = `${sceneId}-${journey?.pair ? [journey.id, journey.pair].sort().join() : journeyId}-${storyMin}`;
  if (reserve.current.key !== reserveKey) reserve.current = { key: reserveKey, h: 0 };
  reserve.current.h = Math.max(reserve.current.h, storyH);
  const pr = !!graph.change;
  const other = otherVersion(journey, scene.journeys, pr);
  const side = journey && (sideOf(journey, !!other) ?? 'after');
  // In PR mode a journey without another version still shows the toggle, its missing side disabled.
  const missing = other ? undefined : journey?.version === 'before' ? 'Removed by this change' : journey?.version === 'after' ? 'Added by this change' : 'No before version: this behaviour is the same before and after the change';
  const node: GraphNode = scene.nodes.find((n) => n.id === sel) ?? scene.nodes[0];
  const kindsHere = useMemo(() => [...new Set(scene.nodes.filter((n) => !n.hidden).map((n) => n.kind))], [scene]);
  const area = graph.areas.find((a) => a.id === (journey?.area ?? scene.area ?? areaId));

  useEffect(() => {
    document.title = graph.title;
  }, [graph.title]);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem('theme', theme);
    } catch {
      /* private window: the theme follows the system next time */
    }
  }, [theme]);
  useEffect(() => {
    try {
      localStorage.setItem('lens', lens);
    } catch {
      /* private window: the lens just resets */
    }
  }, [lens]);

  const stepRef = useRef(step);
  stepRef.current = step;
  const goStep = (i: number) => {
    if (!journey) return;
    const k = Math.max(0, Math.min(journey.steps.length - 1, i));
    stepRef.current = k;
    setStep(k);
    setSel(journey.steps[k].id);
  };

  const curBeat = journey?.steps[step];
  const curSample = curBeat?.sample ?? scene.nodes.find((n) => n.id === curBeat?.id)?.sample;
  const stepMs = curBeat
    ? beatMs(curBeat.say, curSample, curBeat.flows ? 'flows' : step > 0 && journey!.steps[step - 1].id !== curBeat.id ? 'hop' : 'none')
    : 0;
  // Pause keeps the step where it is; resume waits only for the time that was left.
  const [frozen, setFrozen] = useState(false);
  const left = useRef({ key: '', ms: 0 });
  const stepKey = `${sceneId}-${journeyId}-${step}`;
  useEffect(() => {
    if (!playing || !journey) return;
    if (step >= journey.steps.length - 1) {
      setPlaying(false);
      return;
    }
    if (left.current.key !== stepKey) left.current = { key: stepKey, ms: stepMs };
    const started = performance.now();
    const t = setTimeout(() => goStep(step + 1), left.current.ms);
    return () => {
      clearTimeout(t);
      left.current.ms = Math.max(0, left.current.ms - (performance.now() - started));
    };
  }, [playing, step, journey]);
  useEffect(() => setFrozen(false), [stepKey]);
  const togglePlay = () => {
    if (playing) {
      setPlaying(false);
      setFrozen(true);
    } else {
      if (journey && step >= journey.steps.length - 1) {
        left.current.key = '';
        goStep(0);
      }
      setFrozen(false);
      setPlaying(true);
    }
  };

  /** Jump anywhere: rail, palette, case lists, dives. */
  const go = (t: Target, play = true) => {
    const s = graph.scenes.find((x) => x.id === t.scene);
    if (!s) return;
    if (phone) {
      setRailOpen(false);
      setSheetOpen(false);
    }
    setSceneId(s.id);
    const j = t.journey ? s.journeys.find((x) => x.id === t.journey) : t.node || t.journey === null ? undefined : s.journeys[0];
    setJourneyId(j?.id);
    if (j && isPath(j)) setLastPath(j.id);
    setAreaId(t.area ?? j?.area ?? s.area ?? (s.id === system.id ? areaId : undefined));
    const at = j && t.node ? Math.max(0, j.steps.findIndex((st) => st.id === t.node)) : 0;
    stepRef.current = at;
    setStep(at);
    setPlaying(!!t.journey && play && !t.node);
    setSel(t.node ?? j?.steps[at]?.id ?? s.nodes[0].id);
  };
  const play = () => {
    if (!journey) return;
    if (step >= journey.steps.length - 1) goStep(0);
    setPlaying(true);
  };
  const dive = (n: GraphNode) => {
    if (!n.dive || exiting) return;
    setPlaying(false);
    setExiting(n.id);
    setTimeout(() => {
      setExiting(undefined);
      go({ scene: n.dive! }, false);
    }, 430);
  };
  const switchVersion = () => {
    if (!other) return;
    const k = Math.min(step, other.steps.length - 1);
    setPlaying(false);
    setJourneyId(other.id);
    stepRef.current = k;
    setStep(k);
    setSel(other.steps[k].id);
  };
  // A block drawn on several maps is listed once, on the first map that shows it.
  const changed = graph.change
    ? graph.scenes
        .flatMap((sc) => sc.nodes.filter((n) => n.change).map((n) => ({ sc, n })))
        .filter(({ n }, i, all) => all.findIndex((o) => o.n.title === n.title && o.n.change === n.change) === i)
    : [];
  const select = (id: string) => {
    if (phone) setSheetOpen(true);
    setSel(id);
    setPlaying(false);
    const i = journey?.steps.findIndex((s) => s.id === id) ?? -1;
    if (i >= 0) {
      stepRef.current = i;
      setStep(i);
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((o) => !o);
        return;
      }
      if ((e.target as HTMLElement).closest('input, textarea, select')) return;
      if (e.key === '/') {
        e.preventDefault();
        setPaletteOpen(true);
      } else if (!journey) return;
      else if (e.key === 'ArrowRight') {
        setPlaying(false);
        goStep(stepRef.current + 1);
      } else if (e.key === 'ArrowLeft') {
        setPlaying(false);
        goStep(stepRef.current - 1);
      } else if (e.key === ' ') {
        e.preventDefault();
        togglePlay();
      } else if (e.key.toLowerCase() === 'r') {
        goStep(0);
        setPlaying(true);
      }
    };
    // A focused button would also click on Space keyup; keep Space for play and pause only.
    const onKeyUp = (e: KeyboardEvent) => e.key === ' ' && journey && !(e.target as HTMLElement).closest('input') && e.preventDefault();
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKeyUp);
    };
  });

  const beat = journey?.steps[step];
  const hud = useMemo(() => settle(scene.nodes, journey?.steps, journey ? step : -1).hud, [scene, journey, step]);
  const isCase = journey?.kind === 'problem' || journey?.kind === 'fix';
  const pathId = isCase ? (journey!.on?.includes(lastPath ?? '') ? lastPath : journey!.on?.[0]) : journey?.id;
  const parentPath = scene.journeys.find((j) => j.id === pathId);
  const casesHere = scene.journeys.filter((j) => j.on?.includes(pathId ?? ''));
  const fixJourney = journey?.fix ? scene.journeys.find((j) => j.id === journey.fix) : undefined;
  const atEnd = journey ? step === journey.steps.length - 1 : false;
  const sample = beat?.sample ?? (node.id === beat?.id || !journey ? node.sample : undefined);
  const areaFocus =
    areaId && scene.id === system.id && !journey
      ? new Set(system.journeys.filter((j) => j.area === areaId).flatMap((j) => j.steps.flatMap((st) => [st.id, ...(st.flows ?? []).flatMap((f) => [f.from, f.to])])))
      : undefined;
  // A dive only makes sense when it leads somewhere related to what is playing.
  const diveTarget = node.dive ? graph.scenes.find((s) => s.id === node.dive) : undefined;
  const showDive = diveTarget && (!journey?.area || !diveTarget.area || journey.area === diveTarget.area);

  // Context-aware heading and breadcrumb.
  const sceneLabel = scene.level === 'workflow' ? humanize(scene.workflow ?? scene.title) : scene.title;
  const heading = journey && scene.id === system.id ? journey.title : sceneLabel;
  const sub = journey && scene.id === system.id ? journey.trigger : scene.level === 'workflow' ? scene.subtitle : (area?.blurb ?? scene.subtitle);
  const crumbs: { label: string; onClick?: () => void }[] = [{ label: 'Platform', onClick: () => go({ scene: system.id, journey: null, area: undefined }, false) }];
  if (area) crumbs.push({ label: area.title, onClick: () => go({ scene: system.id, area: area.id, journey: null }, false) });
  if (scene.id !== system.id) crumbs.push({ label: sceneLabel });
  if (isCase && parentPath && scene.id === system.id) crumbs.push({ label: parentPath.title, onClick: () => go({ scene: scene.id, journey: parentPath.id }, false) });
  if (journey && scene.id === system.id) crumbs.push({ label: journey.title });

  // A before/after pair is one entry: the version switch flips between the two.
  const listed = (j: GraphJourney) => !otherVersion(j, system.journeys, pr) || sideOf(j, true) !== 'before';
  const areaRows = graph.areas.map((a) => {
    const js = system.journeys.filter((j) => j.area === a.id && listed(j));
    return {
      a,
      paths: js.filter(isPath),
      cases: js.filter((j) => !isPath(j)),
      maps: graph.scenes.filter((s) => s.level === 'pipeline' && s.area === a.id),
      wfs: graph.scenes.filter((s) => s.level === 'workflow' && s.area === a.id),
    };
  });
  const regions = scene.id === system.id
    ? graph.areas.map((a, i) => ({ id: a.id, title: a.title, color: AREA_COLORS[i % AREA_COLORS.length], nodes: scene.nodes.filter((n) => n.id.startsWith(`${a.id}.`)).map((n) => n.id) })).filter((r) => r.nodes.length > 0)
    : [];
  const jKind = journey ? JOURNEY_KIND[journey.kind ?? 'path'] : undefined;
  const stepOfNode = journey && beat?.id === node.id ? step : -1;
  const counts = { added: changed.filter((c) => c.n.change === 'added').length, changed: changed.filter((c) => c.n.change === 'changed').length, removed: changed.filter((c) => c.n.change === 'removed').length };
  const versionSwitch = journey && (other || pr) && (
    <div className="seg ver-seg" role="group" aria-label="Before or after the change">
      <button aria-pressed={side === 'before'} aria-disabled={side !== 'before' && !other ? 'true' : undefined} data-tip={side !== 'before' ? missing : undefined} onClick={() => side !== 'before' && switchVersion()}>
        Before
      </button>
      <button aria-pressed={side === 'after'} aria-disabled={side !== 'after' && !other ? 'true' : undefined} data-tip={side !== 'after' ? missing : undefined} onClick={() => side !== 'after' && switchVersion()}>
        After
      </button>
    </div>
  );
  const lensSwitch = (cls = '') => (
    <div className={`seg${cls}`} role="group" aria-label="Who is reading">
      <button aria-pressed={lens === 'product'} onClick={() => setLens('product')}>Product</button>
      <button aria-pressed={lens === 'engineer'} onClick={() => setLens('engineer')}>Engineer</button>
    </div>
  );
  const journeyRow = (j: GraphJourney) => {
    const k = JOURNEY_KIND[j.kind ?? 'path'];
    return (
      <li key={j.id}>
        <button
          className={`row ${j.kind ?? 'path'}`}
          aria-current={(journeyId === j.id || other?.id === j.id) && scene.id === system.id ? 'true' : undefined}
          onClick={() => go({ scene: system.id, journey: j.id })}
        >
          <Icon name={k.icon} size={16} />
          <span className="row-text">{j.title}</span>
        </button>
      </li>
    );
  };

  return (
    <div
      className={`app${railOpen ? '' : ' rail-closed'}${frozen ? ' frozen' : ''}${phone ? ' phone' : ''}${sheetOpen ? ' sheet-open' : ''}`}
      style={{ ...(railW ? { '--rail-w': `${railW}px` } : {}), ...(panelW ? { '--panel-w': `${panelW}px` } : {}) } as React.CSSProperties}
    >
      {railOpen && (
        <Resizer side="rail" onWidth={(w) => setRailW(Math.min(RAIL_LIMITS[1], Math.max(RAIL_LIMITS[0], w)))} onReset={() => setRailW(undefined)} />
      )}
      <Resizer side="panel" onWidth={(w) => setPanelW(Math.min(PANEL_LIMITS[1], Math.max(PANEL_LIMITS[0], w)))} onReset={() => setPanelW(undefined)} />
      <AssetDefs />
      <Tooltips
        rich={{
          source: () => (
            <div className="tip-source">
              <strong>Where these facts come from</strong>
              <p>Every block, step and case points to a line in these commits. If that code changes, the map fails to build until someone updates it.</p>
              <table>
                <tbody>
                  {Object.entries(graph.repos).map(([name, r]) => (
                    <tr key={name}>
                      <th>{name}</th>
                      <td>{r.branch ?? 'checkout'}</td>
                      <td>
                        {r.url ? (
                          <a href={`${webPath(r.url, 'commit')}/${r.sha}`} target="_blank" rel="noreferrer">
                            {r.sha}
                          </a>
                        ) : (
                          r.sha
                        )}
                        {r.base && <span className="tip-muted"> (before: {r.base.sha})</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="tip-muted">Built {new Date(graph.generatedAt).toLocaleString()}. Rebuild the map to read newer code.</p>
            </div>
          ),
          keys: () => (
            <div className="tip-keys-table">
              <strong>Keyboard</strong>
              <table>
                <tbody>
                  {[
                    ['← →', 'Previous or next step'],
                    ['Space', 'Play or pause'],
                    ['R', 'Replay from the start'],
                    ['Ctrl K or /', 'Find anything'],
                    ['+ − 0', 'Zoom in, out, fit'],
                    ['Esc', 'Close'],
                  ].map(([k, v]) => (
                    <tr key={k}>
                      <th>
                        <kbd>{k}</kbd>
                      </th>
                      <td>{v}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ),
        }}
      />
      {phone && (railOpen || sheetOpen) && (
        <div
          className="scrim"
          aria-hidden="true"
          onClick={() => {
            setRailOpen(false);
            setSheetOpen(false);
          }}
        />
      )}
      <Palette graph={graph} open={paletteOpen} onClose={() => setPaletteOpen(false)} onGo={(t) => go(t)} />

      <header className="top">
        <button className="icon-b rail-toggle" onClick={() => { setSheetOpen(false); setRailOpen((o) => !o); }} aria-label={railOpen ? 'Hide navigation' : 'Show navigation'} aria-expanded={railOpen} data-tip={railOpen ? 'Hide navigation' : 'Show navigation'}>
          <Icon name={phone ? 'menu' : 'panelLeft'} />
        </button>
        <div className="brand">
          <svg width="22" height="22" viewBox="0 0 48 48" aria-hidden="true">
            <path d="M24 6 L42 15 L24 24 L6 15 Z" fill="#C6ECF4" stroke="var(--shape-ink)" strokeWidth="2.5" strokeLinejoin="round" />
            <path d="M6 15 L24 24 L24 42 L6 33 Z" fill="#8ED3E2" stroke="var(--shape-ink)" strokeWidth="2.5" strokeLinejoin="round" />
            <path d="M24 24 L42 15 L42 33 L24 42 Z" fill="#F5C35C" stroke="var(--shape-ink)" strokeWidth="2.5" strokeLinejoin="round" />
          </svg>
          <span className="brand-name">{graph.title}</span>
        </div>
        <span className="top-sep" aria-hidden="true" />
        <nav aria-label="Location" className="crumbs">
          {crumbs.map((c, i) => (
            <span key={`${c.label}-${i}`} className={`crumb-wrap${i === crumbs.length - 1 ? ' last' : ''}`}>
              {i > 0 && <Icon name="chevRight" size={14} className="crumb-sep" />}
              {c.onClick && i < crumbs.length - 1 ? (
                <button className="crumb" onClick={c.onClick}>
                  {c.label}
                </button>
              ) : (
                <span className="crumb here" aria-current="page" data-tip={c.label} data-tip-truncated>
                  {c.label}
                </span>
              )}
            </span>
          ))}
        </nav>
        <button className="top-search" onClick={() => setPaletteOpen(true)} aria-label="Search journeys, blocks and steps">
          <Icon name="search" size={16} />
          <span className="top-search-text">Search journeys, blocks and steps</span>
          <kbd>Ctrl K</kbd>
        </button>
        <div className="top-right">
          {lensSwitch(' lens-seg')}
          <span className="top-sep" aria-hidden="true" />
          <button className="icon-b" onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))} aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'} data-tip={theme === 'dark' ? 'Light theme' : 'Dark theme'}>
            <Icon name={theme === 'dark' ? 'sun' : 'moon'} />
          </button>
          <button className="icon-b info" data-tip-rich="source" aria-label="Where these facts come from">
            <Icon name="info" />
          </button>
          {phone && (
            <button className="icon-b sheet-b" onClick={() => { setRailOpen(false); setSheetOpen((o) => !o); }} aria-expanded={sheetOpen} aria-label="Block details">
              <Icon name="panelRight" />
            </button>
          )}
        </div>
      </header>

      <aside className="rail" aria-label="Navigate" hidden={!railOpen}>
        {phone && lensSwitch(' rail-lens')}
        {graph.change && (
          <section className="change-card" aria-label="This change">
            <div className="change-eyebrow">
              <Icon name="diff" size={14} />
              This change
              <span className="change-counts">
                {(['added', 'changed', 'removed'] as const).filter((c) => counts[c] > 0).map((c) => (
                  <span key={c} className={`chg-${c}`} data-tip={`${counts[c]} ${c}`}>
                    {CHANGE_SIGN[c]}
                    {counts[c]}
                  </span>
                ))}
              </span>
            </div>
            {graph.change.url ? (
              <a className="change-title" href={graph.change.url} target="_blank" rel="noreferrer">
                {graph.change.title}
              </a>
            ) : (
              <strong className="change-title">{graph.change.title}</strong>
            )}
            {graph.change.summary && <p>{graph.change.summary}</p>}
            {changed.length > 0 && (
              <ul>
                {changed.map(({ sc, n }) => (
                  <li key={`${sc.id}-${n.id}`}>
                    <button
                      className={`chg-b chg-${n.change}`}
                      aria-current={sc.id === sceneId && n.id === sel ? 'true' : undefined}
                      onClick={() => {
                        go({ scene: sc.id, journey: null }, false);
                        setSel(n.id);
                      }}
                    >
                      <span className="chg-mark" aria-label={CHANGE_LABEL[n.change!]}>
                        <Icon name={CHANGE_MARK[n.change!]} size={12} />
                      </span>
                      <span className="row-text">{n.short}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
        <button className="row map-row" aria-current={sceneId === system.id && !areaId ? 'page' : undefined} onClick={() => go({ scene: system.id, journey: null, area: undefined }, false)}>
          <Icon name="map" size={17} />
          <span className="row-text">Whole platform</span>
        </button>
        <div className="rail-group">
          <h2 className="sec-label">Areas</h2>
          <ul className="areas">
            {areaRows.map(({ a, paths, cases, maps, wfs }) => {
              const here = areaId === a.id;
              return (
                <li key={a.id} className={`area${here ? ' here' : ''}`}>
                  <button className="area-b" aria-expanded={here} onClick={() => (here ? setAreaId(undefined) : go({ scene: system.id, area: a.id, journey: null }, false))}>
                    <Icon name={here ? 'chevDown' : 'chevRight'} size={15} className="area-chev" />
                    <span className="area-dot" style={{ background: AREA_COLORS[graph.areas.indexOf(a) % AREA_COLORS.length] }} aria-hidden="true" />
                    <span className="area-name">{a.title}</span>
                    <span className="count" data-tip={`${paths.length} journeys\n${cases.length} problems and fixes\n${wfs.length} workflows`} data-tip-title="In this area">
                      {paths.length + cases.length}
                    </span>
                  </button>
                  {here && (
                    <div className="area-body">
                      {maps.length > 0 && (
                        <ul className="rows">
                          {maps.map((sc) => (
                            <li key={sc.id}>
                              <button className="row" aria-current={sc.id === sceneId ? 'page' : undefined} onClick={() => go({ scene: sc.id }, false)}>
                                <Icon name="layers" size={16} />
                                <span className="row-text">{sc.title}</span>
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                      {paths.length + cases.length + wfs.length === 0 && <p className="empty">Nothing mapped here yet.</p>}
                      {paths.length > 0 && (
                        <>
                          <h3 className="sec-label">Journeys<span className="count">{paths.length}</span></h3>
                          <ul className="rows">{paths.map(journeyRow)}</ul>
                        </>
                      )}
                      {cases.length > 0 && (
                        <>
                          <h3 className="sec-label">What can go wrong<span className="count">{cases.length}</span></h3>
                          <ul className="rows">{cases.map(journeyRow)}</ul>
                        </>
                      )}
                      {wfs.length > 0 && (
                        <>
                          <h3 className="sec-label">Workflows<span className="count">{wfs.length}</span></h3>
                          <ul className="rows">
                            {wfs.map((w) => (
                              <li key={w.id}>
                                <button className="row" aria-current={w.id === sceneId ? 'page' : undefined} onClick={() => go({ scene: w.id }, false)}>
                                  <Icon name="workflow" size={16} />
                                  <span className="row-text">
                                    {humanize(w.workflow ?? w.title)}
                                    {lens === 'engineer' && <span className="row-sub mono">{w.workflow}</span>}
                                  </span>
                                </button>
                              </li>
                            ))}
                          </ul>
                        </>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      </aside>

      <main className="stage">
        <div className="stage-head" key={`head-${scene.id}-${journey?.id ?? ''}`}>
          <div className="stage-title">
            {(jKind || area) && (
              <div className="eyebrow">
                {jKind && (
                  <span className={`kind-pill ${journey!.kind ?? 'path'}`}>
                    <Icon name={jKind.icon} size={13} />
                    {jKind.label}
                  </span>
                )}
                {area && <span>{area.title}</span>}
              </div>
            )}
            <h1>{heading}</h1>
            {sub && (
              <p data-tip={sub} data-tip-truncated>
                {sub}
              </p>
            )}
          </div>
          {versionSwitch && (
            <div className="version">
              <span>Version</span>
              {versionSwitch}
            </div>
          )}
        </div>
        <Scene
          key={scene.id}
          scene={scene}
          selected={node.id}
          onSelect={select}
          journey={journey}
          stepIndex={step}
          exiting={exiting}
          focus={areaFocus}
          reserveBottom={reserve.current.h}
          frozen={frozen}
          kinds={kindsHere.map((k) => ({ kind: k, label: kindLabel(k, scene) }))}
          regions={regions}
        />
        {((journey && beat) || sample) && (
          <div className={`story-card${beat?.tone ? ` tone-${beat.tone}` : ''}${sample ? ' has-sample' : ''}${storyMin ? ' min' : ''}`} key={`${journey?.id ?? 'free'}-${step}-${node.id}`} ref={storyRef} aria-live="polite">
            <div className="story-head">
              {journey ? (
                <span className="step-badge">
                  {step + 1} / {journey.steps.length}
                </span>
              ) : (
                <span className="step-badge free">
                  <Icon name="layers" size={14} />
                </span>
              )}
              <p>{beat?.say ?? sample?.caption}</p>
              <button
                className="icon-b story-min"
                onClick={() => setStoryMin((m) => !m)}
                aria-expanded={!storyMin}
                aria-label={storyMin ? 'Show the step and its example' : 'Collapse to one line'}
                data-tip={storyMin ? 'Show the step and its example' : 'Collapse to one line'}
              >
                <Icon name={storyMin ? 'chevUp' : 'chevDown'} />
              </button>
            </div>
            {sample && !storyMin && (
              <div className="story-data">
                <div className="story-sub">
                  {beat?.say && sample.caption ? <span>{sample.caption}</span> : <span />}
                  <span className="story-tag">Example values</span>
                </div>
                <SampleView sample={sample} story />
              </div>
            )}
          </div>
        )}
      </main>

      <aside className={`panel${journey ? ' story' : ''}${isCase ? ` case-${journey!.kind}` : ''}`} aria-label="Details" {...(phone && !sheetOpen ? { inert: '' } : {})}>
        {phone && (
          <button className="sheet-close" onClick={() => setSheetOpen(false)} aria-label="Close details">
            <span aria-hidden="true" />
          </button>
        )}
        <div className="panel-head" key={`${scene.id}-${node.id}`}>
          <div className="block-row">
            <span className="tile">
              <KindSwatch kind={node.kind} />
            </span>
            <div className="block-id">
              <span className="block-title" data-tip={node.title} data-tip-truncated>
                {scene.level === 'workflow' && lens === 'product' ? humanize(node.title) : node.title}
              </span>
              <span className="block-kind">
                {kindLabel(node.kind, scene)}
                {stepOfNode >= 0 && ` · step ${stepOfNode + 1} of ${journey!.steps.length}`}
              </span>
            </div>
          </div>
          {node.change && (
            <div className={`change-box chg-${node.change}`}>
              <span>
                <Icon name={CHANGE_MARK[node.change]} size={13} />
                {CHANGE_LABEL[node.change]}
              </span>
              {node.changeNote && <p>{node.changeNote}</p>}
            </div>
          )}
        </div>

        <div className="panel-in" key={`${journey?.id ?? 'free'}-${step}-${node.id}`}>
          {!journey && <p className="plain">{node.plain}</p>}
          {hud.length > 0 && (
            <section className="sec">
              <h2 className="sec-label">What the code sees</h2>
              <div className="hud" aria-live="polite">
                {hud.map((h) => (
                  <div key={h.label} className={`hud-chip tone-${h.tone ?? 'info'}`}>
                    <span className="hud-label">{h.label}</span>
                    <span key={h.value} className="hud-value">
                      {h.value}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}
          {beat?.why && (
            <section className="sec">
              <h2 className="sec-label">Why</h2>
              <p className="sec-text">{beat.why}</p>
            </section>
          )}
          {sample && (
            <details className="full-sample">
              <summary>
                <Icon name="chevRight" size={15} />
                See every column of this example
              </summary>
              <SampleView sample={sample} links={sample.code && sourceLinks(graph, sample.code)} />
            </details>
          )}

          {isCase && atEnd && (
            <div className={`recap tone-${journey!.kind === 'problem' ? 'bad' : 'good'}`}>
              <span className="recap-title">
                <Icon name={journey!.kind === 'problem' ? 'alert' : 'shieldCheck'} size={15} />
                {journey!.kind === 'problem' ? 'What happened' : 'How the code handled it'}
              </span>
              <ol>
                {journey!.steps.map((st, i) => (
                  <li key={i} className={st.tone ? `tone-${st.tone}` : undefined}>
                    {st.say}
                  </li>
                ))}
              </ol>
              {fixJourney && (
                <button className="btn primary wide" onClick={() => go({ scene: scene.id, journey: fixJourney.id })}>
                  <Icon name="shieldCheck" size={16} />
                  See the fix: {fixJourney.title}
                </button>
              )}
              {parentPath && (
                <button className="btn wide" onClick={() => go({ scene: scene.id, journey: parentPath.id })}>
                  <Icon name="arrowLeft" size={16} />
                  Back to “{parentPath.title}”
                </button>
              )}
            </div>
          )}

          {journey && node.plain !== beat?.say && (
            <section className="sec">
              <h2 className="sec-label">About this block</h2>
              <p className="sec-text">{node.plain}</p>
            </section>
          )}

          {!isCase && casesHere.length > 0 && (
            <section className="sec">
              <h2 className="sec-label">On this journey</h2>
              <div className="cases">
                {casesHere.map((c) => {
                  const k = JOURNEY_KIND[c.kind ?? 'problem'];
                  return (
                    <button key={c.id} className={`case-b ${c.kind}`} onClick={() => go({ scene: scene.id, journey: c.id })}>
                      <span className="case-icon">
                        <Icon name={k.icon} size={15} />
                      </span>
                      <span className="case-text">
                        {c.title}
                        <span className="case-sub">{pr && c.version ? (c.version === 'before' ? 'Before the change' : 'After the change') : k.label}</span>
                      </span>
                      <Icon name="chevRight" size={16} className="case-chev" />
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {!journey && node.facts && node.facts.length > 0 && (
            <section className="sec">
              <h2 className="sec-label">Worth knowing</h2>
              <ul className="facts">
                {node.facts.map((f) => (
                  <li key={f}>{f}</li>
                ))}
              </ul>
            </section>
          )}

          {lens === 'engineer' && (node.tech || beat?.code || node.anchor) && (
            <section className="sec">
              <h2 className="sec-label">In the code</h2>
              {node.tech && <p className="tech">{node.tech}</p>}
              {beat?.code && <CodeRow graph={graph} anchor={beat.code} label="Where the code decides this" />}
              {node.anchor && (!beat?.code || beat.code.file !== node.anchor.file || beat.code.line !== node.anchor.line) && (
                <CodeRow graph={graph} anchor={node.anchor} label="Where this block lives" />
              )}
            </section>
          )}

          {showDive && (
            <button className="btn primary wide" onClick={() => dive(node)}>
              <Icon name="enterInside" size={16} />
              Go inside: {diveTarget!.title}
            </button>
          )}
        </div>
      </aside>

      <nav className="stepper" aria-label="Journey">
        {(playing || frozen) && journey && step < journey.steps.length - 1 && <div className="play-progress" key={`${journey.id}-${step}`} style={{ animationDuration: `${stepMs}ms` }} />}
        {journey ? (
          <>
            {phone && (
              <div className="bar-now">
                <span className="now-title">{node.short}</span>
                {versionSwitch}
              </div>
            )}
            <div className="transport">
              <button className="btn icon" onClick={() => { setPlaying(false); goStep(step - 1); }} disabled={step === 0} aria-label="Previous step" data-tip="Previous step" data-tip-keys="←">
                <Icon name="prev" size={16} />
              </button>
              <button className="btn primary play" onClick={togglePlay}>
                <Icon name={playing ? 'pause' : atEnd ? 'replay' : 'play'} size={16} />
                {playing ? 'Pause' : atEnd ? 'Replay' : frozen ? 'Resume' : 'Play'}
              </button>
              <button className="btn icon" onClick={() => { setPlaying(false); goStep(step + 1); }} disabled={atEnd} aria-label="Next step" data-tip="Next step" data-tip-keys="→">
                <Icon name="next" size={16} />
              </button>
            </div>
            <ol className={`steps${journey.steps.length > 4 ? ' many' : ''}`} style={{ '--n': journey.steps.length } as React.CSSProperties}>
              {journey.steps.map((s, i) => {
                const n = scene.nodes.find((x) => x.id === s.id)!;
                const name = scene.level === 'workflow' ? humanize(n.short) : n.short;
                return (
                  <li key={`${s.id}-${i}`} className={`stp${i === step ? ' cur' : i < step ? ' done' : ''}${s.tone ? ` tone-${s.tone}` : ''}`}>
                    <button
                      aria-current={i === step ? 'step' : undefined}
                      aria-label={`Step ${i + 1}: ${name}`}
                      onClick={() => {
                        setPlaying(false);
                        goStep(i);
                      }}
                      data-tip={s.say}
                      data-tip-title={`Step ${i + 1}: ${name}`}
                    >
                      <span className="dot">{i < step ? <Icon name="check" size={13} /> : i + 1}</span>
                      <span className="nm">{name}</span>
                    </button>
                  </li>
                );
              })}
            </ol>
            <div className="bar-end">
              <button className="icon-b" onClick={() => { left.current.key = ''; goStep(0); setPlaying(true); }} aria-label="Replay from the start" data-tip="Replay from the start" data-tip-keys="R">
                <Icon name="replay" />
              </button>
              <button className="icon-b keys-help" data-tip-rich="keys" aria-label="Keyboard shortcuts">
                <Icon name="keyboard" />
              </button>
            </div>
          </>
        ) : (
          <div className="idle">
            <span>Pick a journey on the left or press</span>
            <kbd>Ctrl K</kbd>
            <span>to find anything. Or start here:</span>
            {system.journeys.filter((j) => (!areaId || j.area === areaId) && isPath(j) && listed(j)).slice(0, 3).map((j) => (
              <button key={j.id} className="chip" onClick={() => go({ scene: system.id, journey: j.id })}>
                <Icon name="play" size={13} />
                {j.title}
              </button>
            ))}
          </div>
        )}
      </nav>
    </div>
  );
}
