import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AssetDefs, KINDS, KindSwatch } from './Assets.tsx';
import { Palette, type Target } from './Palette.tsx';
import { settle } from './beats.ts';
import { SampleView } from './Sample.tsx';
import { Scene } from './Scene.tsx';
import { Tooltips } from './Tooltip.tsx';
import type { Frame, Graph, GraphJourney, GraphNode, GraphScene, Kind, ResolvedAnchor } from './types.ts';

type Lens = 'product' | 'engineer';
type RailTab = 'journeys' | 'cases' | 'workflows';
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

function CodeCard({ graph, anchor, label }: { graph: Graph; anchor: ResolvedAnchor; label: string }) {
  const l = sourceLinks(graph, anchor);
  return (
    <div className="src">
      <span className="kind">
        {label}
        {anchor.at === 'base' && <span className="before-tag">before the change</span>}
      </span>
      <code data-tip={anchor.file}>
        {anchor.file}:{anchor.line}
      </code>
      <div className="src-links">
        {l.editor && <a href={l.editor}>Open in editor</a>}
        {l.web && (
          <a href={l.web} target="_blank" rel="noreferrer">
            Open on {l.host}
          </a>
        )}
      </div>
    </div>
  );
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
const CHANGE_MARK = { added: '+', changed: '~', removed: '−' } as const;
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
  const [railTab, setRailTab] = useState<RailTab>('journeys');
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

  const hasWorkflows = graph.scenes.some((sc) => sc.level === 'workflow');
  // A before/after pair is one entry: the stepper switches between the two.
  const listed = (j: GraphJourney) => !otherVersion(j, system.journeys, pr) || sideOf(j, true) !== 'before';
  const areaRows = graph.areas.map((a) => {
    const js = system.journeys.filter((j) => j.area === a.id && listed(j));
    return { a, paths: js.filter(isPath), cases: js.filter((j) => !isPath(j)), wfs: graph.scenes.filter((s) => s.level === 'workflow' && s.area === a.id) };
  });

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
        <div className="top-left">
        <button className="rail-toggle" onClick={() => { setSheetOpen(false); setRailOpen((o) => !o); }} aria-label={railOpen ? 'Hide navigation' : 'Show navigation'} aria-expanded={railOpen}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
            <path d="M4 6h16M4 12h16M4 18h16" />
          </svg>
        </button>
        <div className="brand">
          <svg width="24" height="24" viewBox="0 0 48 48" aria-hidden="true">
            <path d="M24 6 L42 15 L24 24 L6 15 Z" fill="#C6ECF4" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round" />
            <path d="M6 15 L24 24 L24 42 L6 33 Z" fill="#8ED3E2" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round" />
            <path d="M24 24 L42 15 L42 33 L24 42 Z" fill="#F5C35C" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round" />
          </svg>
          {graph.title}
        </div>
        <nav aria-label="Location" className="crumbs">
          {crumbs.map((c, i) => (
            <span key={`${c.label}-${i}`} className="crumb-wrap">
              {i > 0 && <span aria-hidden="true">›</span>}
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
        </div>
        <button className="search-b top-search" onClick={() => setPaletteOpen(true)}>
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
            <circle cx="11" cy="11" r="7" />
            <path d="M20 20l-3.5-3.5" />
          </svg>
          <span className="top-search-text">Find a journey, problem, block, workflow or step</span>
          <kbd>Ctrl K</kbd>
        </button>
        <div className="top-right">
        {phone && (
          <button className="sheet-b" onClick={() => { setRailOpen(false); setSheetOpen((o) => !o); }} aria-expanded={sheetOpen} aria-label="Details">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
              <circle cx="12" cy="12" r="9" />
              <path d="M12 11v6M12 7.5v.01" />
            </svg>
          </button>
        )}
        <span className="info" tabIndex={0} data-tip-rich="source" aria-label="Where these facts come from">
          i
        </span>
        <div className="seg" role="group" aria-label="Who is reading">
          <button aria-pressed={lens === 'product'} onClick={() => setLens('product')}>Product</button>
          <button aria-pressed={lens === 'engineer'} onClick={() => setLens('engineer')}>Engineer</button>
        </div>
        </div>
      </header>

      <aside className="rail" aria-label="Navigate" hidden={!railOpen}>
        {phone && (
          <div className="seg rail-lens" role="group" aria-label="Who is reading">
            <button aria-pressed={lens === 'product'} onClick={() => setLens('product')}>Product</button>
            <button aria-pressed={lens === 'engineer'} onClick={() => setLens('engineer')}>Engineer</button>
          </div>
        )}
        {graph.change && (
          <section className="change-card" aria-label="This change">
            <span className="change-eyebrow">This change</span>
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
                      <span className="chg-mark" aria-hidden="true">{CHANGE_MARK[n.change!]}</span>
                      <span className="list-title">{n.short}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
        <div className="rail-maps">
          <button className="map-b" aria-current={sceneId === system.id && !areaId ? 'page' : undefined} onClick={() => go({ scene: system.id, journey: null, area: undefined }, false)}>
            Whole platform
          </button>
        </div>
        <h2>Areas</h2>
        <ul className="areas">
          {areaRows.map(({ a, paths, cases, wfs }) => {
            const here = areaId === a.id;
            const list = railTab === 'journeys' ? paths : railTab === 'cases' ? cases : wfs;
            return (
              <li key={a.id} className={`area${here ? ' here' : ''}`}>
                <button className="area-b" aria-expanded={here} onClick={() => (here ? setAreaId(undefined) : go({ scene: system.id, area: a.id, journey: null }, false))} data-tip={a.title} data-tip-truncated>
                  <span className="area-dot" style={{ background: AREA_COLORS[graph.areas.indexOf(a) % AREA_COLORS.length] }} aria-hidden="true" />
                  <span className="area-name">{a.title}</span>
                  <span className="area-badge" data-tip={`${paths.length} journeys\n${cases.length} problems and fixes\n${wfs.length} workflows`} data-tip-title="In this area">
                    {paths.length + cases.length}
                  </span>
                </button>
                {here && (
                  <div className="area-body">
                    {graph.scenes.some((sc) => sc.level === 'pipeline' && sc.area === a.id) && (
                      <div className="area-maps">
                        {graph.scenes
                          .filter((sc) => sc.level === 'pipeline' && sc.area === a.id)
                          .map((sc) => (
                            <button key={sc.id} className="map-chip" aria-current={sc.id === sceneId ? 'page' : undefined} onClick={() => go({ scene: sc.id }, false)} data-tip={sc.title} data-tip-truncated>
                              <span aria-hidden="true">◇</span> {sc.title}
                            </button>
                          ))}
                      </div>
                    )}
                    <div className="tabs" role="tablist">
                      {(hasWorkflows ? (['journeys', 'cases', 'workflows'] as RailTab[]) : (['journeys', 'cases'] as RailTab[])).map((t) => (
                        <button key={t} role="tab" aria-selected={railTab === t} onClick={() => setRailTab(t)}>
                          {t === 'journeys' ? 'Journeys' : t === 'cases' ? 'Cases' : 'Workflows'}
                          <span>{t === 'journeys' ? paths.length : t === 'cases' ? cases.length : wfs.length}</span>
                        </button>
                      ))}
                    </div>
                    <ul className="area-list" role="tabpanel">
                      {list.length === 0 && <li className="empty">Nothing mapped here yet.</li>}
                      {railTab === 'workflows'
                        ? wfs.map((w) => (
                            <li key={w.id}>
                              <button className="list-b" aria-current={w.id === sceneId ? 'page' : undefined} onClick={() => go({ scene: w.id }, false)} data-tip={humanize(w.workflow ?? w.title)} data-tip-truncated>
                                <span className="list-title">{humanize(w.workflow ?? w.title)}</span>
                                {lens === 'engineer' && <span className="list-sub mono">{w.workflow}</span>}
                              </button>
                            </li>
                          ))
                        : (list as GraphJourney[]).map((j) => (
                            <li key={j.id}>
                              <button
                                className={`list-b ${j.kind ?? 'path'}`}
                                aria-current={(journeyId === j.id || other?.id === j.id) && scene.id === system.id ? 'true' : undefined}
                                onClick={() => go({ scene: system.id, journey: j.id })}
                                data-tip={j.title}
                                data-tip-truncated
                              >
                                <span className="list-icon" aria-hidden="true">
                                  {j.kind === 'problem' ? '!' : j.kind === 'fix' ? '✓' : '▶'}
                                </span>
                                <span className="list-title">{j.title}</span>
                              </button>
                            </li>
                          ))}
                    </ul>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
        <details className="shapes">
          <summary>What the shapes mean</summary>
          <ul className="legend">
            {kindsHere.map((k) => (
              <li key={k}>
                <KindSwatch kind={k} />
                {kindLabel(k, scene)}
              </li>
            ))}
          </ul>
        </details>
      </aside>

      <main className="stage">
        <div className="stage-band" key={`head-${scene.id}-${journey?.id ?? ''}`}>
          {area && <span className="eyebrow">{area.title}</span>}
          <h1>{heading}</h1>
          <p>{sub}</p>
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
          reserveBottom={storyH}
          frozen={frozen}
        />
        {((journey && beat) || sample) && (
          <div className={`story-card${beat?.tone ? ` tone-${beat.tone}` : ''}${sample ? ' has-sample' : ''}${storyMin ? ' min' : ''}`} key={`${journey?.id ?? 'free'}-${step}-${node.id}`} ref={storyRef} aria-live="polite">
            <div className="caption-row">
              <span className="caption-step">{journey ? step + 1 : '◇'}</span>
              <p>{beat?.say ?? sample?.caption}</p>
              <button
                className="story-min"
                onClick={() => setStoryMin((m) => !m)}
                aria-expanded={!storyMin}
                aria-label={storyMin ? 'Show the step and its example' : 'Minimize to one line'}
                data-tip={storyMin ? 'Show the step and its example' : 'Minimize to one line'}
              >
                {storyMin ? '▴' : '▾'}
              </button>
            </div>
            {sample && !storyMin && (
              <div className="story-data">
                {beat?.say && sample.caption && <p className="story-sub">{sample.caption}</p>}
                <SampleView sample={sample} story />
                <span className="story-tag">Example values</span>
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
        <div className="block-head" key={`${scene.id}-${node.id}`}>
          <KindSwatch kind={node.kind} />
          <div className="block-id">
            <span className="block-title" data-tip={node.title} data-tip-truncated>
              {scene.level === 'workflow' && lens === 'product' ? humanize(node.title) : node.title}
            </span>
            <span className="block-kind">{kindLabel(node.kind, scene)}</span>
          </div>
        </div>

        <div className="panel-in" key={`${journey?.id ?? 'free'}-${step}-${node.id}`}>
          {isCase && (
            <span className={`case-tag tone-${journey!.kind === 'problem' ? 'bad' : 'good'}`}>
              {journey!.kind === 'problem' ? 'What can go wrong' : 'How it is handled'}
            </span>
          )}
          {node.change && (
            <div className={`change-box chg-${node.change}`}>
              <span>{CHANGE_LABEL[node.change]}</span>
              {node.changeNote && <p>{node.changeNote}</p>}
            </div>
          )}
          {!journey && <p className="plain">{node.plain}</p>}
          {hud.length > 0 && (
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
          )}
          {beat?.why && (
            <div className="why">
              <span>Why</span>
              <p>{beat.why}</p>
            </div>
          )}
          {sample && (
            <details className="full-sample">
              <summary>See every column of this example</summary>
              <SampleView sample={sample} links={sample.code && sourceLinks(graph, sample.code)} />
            </details>
          )}

          {isCase && atEnd && (
            <div className={`recap tone-${journey!.kind === 'problem' ? 'bad' : 'good'}`}>
              <span className="recap-title">{journey!.kind === 'problem' ? 'What happened' : 'How the code handled it'}</span>
              <ol>
                {journey!.steps.map((st, i) => (
                  <li key={i} className={st.tone ? `tone-${st.tone}` : undefined}>
                    {st.say}
                  </li>
                ))}
              </ol>
              {fixJourney && (
                <button className="btn go wide" onClick={() => go({ scene: scene.id, journey: fixJourney.id })}>
                  See the fix: {fixJourney.title}
                </button>
              )}
              {parentPath && (
                <button className="btn wide" onClick={() => go({ scene: scene.id, journey: parentPath.id })}>
                  Back to “{parentPath.title}”
                </button>
              )}
            </div>
          )}

          {!isCase && casesHere.length > 0 && (
            <div className="cases">
              <span className="cases-title">On this journey</span>
              {casesHere.map((c) => (
                <button key={c.id} className={`case-b ${c.kind}`} onClick={() => go({ scene: scene.id, journey: c.id })} data-tip={c.title} data-tip-truncated>
                  <span className="list-icon" aria-hidden="true">
                    {c.kind === 'problem' ? '!' : '✓'}
                  </span>
                  <span>{c.title}</span>
                </button>
              ))}
            </div>
          )}

          {journey && node.plain !== beat?.say && (
            <div className="about">
              <span className="about-title">About this block</span>
              <p>{node.plain}</p>
            </div>
          )}

          {!journey && node.facts && node.facts.length > 0 && (
            <div className="facts">
              <span>Worth knowing</span>
              {node.facts.map((f) => (
                <p key={f}>{f}</p>
              ))}
            </div>
          )}

          {lens === 'engineer' && (
            <>
              {node.tech && <p className="tech">{node.tech}</p>}
              {beat?.code && <CodeCard graph={graph} anchor={beat.code} label="Where the code decides this" />}
              {node.anchor && (!beat?.code || beat.code.file !== node.anchor.file || beat.code.line !== node.anchor.line) && (
                <CodeCard graph={graph} anchor={node.anchor} label="Where this block lives" />
              )}
            </>
          )}

          {showDive && (
            <button className="btn go wide" onClick={() => dive(node)}>
              Go inside: {diveTarget!.title}
            </button>
          )}
        </div>
      </aside>

      <nav className="stepper" aria-label="Journey">
        {(playing || frozen) && journey && step < journey.steps.length - 1 && <div className="play-progress" key={`${journey.id}-${step}`} style={{ animationDuration: `${stepMs}ms` }} />}
        {journey ? (
          <>
            <div className="now">
              <span className={`now-kind ${journey.kind ?? 'path'}`}>{journey.kind === 'problem' ? 'Problem' : journey.kind === 'fix' ? 'Handled' : 'Journey'}</span>
              <span className="now-title" data-tip={journey.title} data-tip-truncated>
                {journey.title}
              </span>
              {(other || pr) && (
                <div className="seg ver-seg" role="group" aria-label="Before or after the change">
                  <button aria-pressed={side === 'before'} aria-disabled={side !== 'before' && !other ? 'true' : undefined} data-tip={side !== 'before' ? missing : undefined} onClick={() => side !== 'before' && switchVersion()}>
                    Before
                  </button>
                  <button aria-pressed={side === 'after'} aria-disabled={side !== 'after' && !other ? 'true' : undefined} data-tip={side !== 'after' ? missing : undefined} onClick={() => side !== 'after' && switchVersion()}>
                    After
                  </button>
                </div>
              )}
            </div>
            <div className="steps">
              <div className="steps-inner" style={{ '--n': journey.steps.length } as React.CSSProperties}>
              <div className="rail-line" style={{ left: `calc(100% / ${journey.steps.length * 2})`, width: `calc(100% - 100% / ${journey.steps.length})` }}>
                <span style={{ width: `${(step / Math.max(1, journey.steps.length - 1)) * 100}%` }} />
              </div>
              {journey.steps.map((s, i) => {
                const n = scene.nodes.find((x) => x.id === s.id)!;
                const name = scene.level === 'workflow' ? humanize(n.short) : n.short;
                return (
                  <button
                    key={`${s.id}-${i}`}
                    className={`stp${i === step ? ' cur' : i < step ? ' done' : ''}${s.tone ? ` tone-${s.tone}` : ''}`}
                    aria-current={i === step ? 'step' : undefined}
                    onClick={() => {
                      setPlaying(false);
                      goStep(i);
                    }}
                    data-tip={s.say}
                    data-tip-title={`Step ${i + 1}`}
                  >
                    <span className="dot">{i + 1}</span>
                    <span className="nm">{name}</span>
                  </button>
                );
              })}
              </div>
            </div>
            <div className="controls">
              <button className="btn icon" onClick={() => { setPlaying(false); goStep(step - 1); }} disabled={step === 0} aria-label="Previous step">
                ◀
              </button>
              <button className="btn go play" onClick={togglePlay}>
                {playing ? 'Pause' : atEnd ? 'Replay' : frozen ? 'Resume' : 'Play'}
              </button>
              <button className="btn icon" onClick={() => { setPlaying(false); goStep(step + 1); }} disabled={atEnd} aria-label="Next step">
                ▶
              </button>
              <span className="keys-help" tabIndex={0} data-tip-rich="keys" aria-label="Keyboard shortcuts">
                ?
              </span>
            </div>
          </>
        ) : (
          <div className="idle">
            <span>Pick a journey from the left, press</span>
            <kbd>Ctrl K</kbd>
            <span>to find anything, or start here:</span>
            {system.journeys.filter((j) => (!areaId || j.area === areaId) && isPath(j) && listed(j)).slice(0, 3).map((j) => (
              <button key={j.id} className="chip path" onClick={() => go({ scene: system.id, journey: j.id })}>
                ▶ {j.title}
              </button>
            ))}
          </div>
        )}
      </nav>
    </div>
  );
}
