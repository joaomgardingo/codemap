import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { KINDS, KindSwatch } from './Assets.tsx';
import { Icon } from './Icon.tsx';
import { settle } from './beats.ts';
import { approach, easeInOut, pointAt, roundCorners, toPath, track, type Pt, type Track } from './motion.ts';
import type { EdgeKind, Fate, FlowKind, GraphJourney, GraphScene, Kind } from './types.ts';

const SPREAD = 1.45;
type UV = [number, number];
const project = ([u, v]: UV): Pt => ({ x: 60 * SPREAD * (u - v), y: 30 * SPREAD * (u + v) });
const SVG_NS = 'http://www.w3.org/2000/svg';

/** Iso L-route between two grid points: along u first, then along v. */
function corners(a: UV, b: UV): Pt[] {
  const pts = [project(a), project([b[0], a[1]]), project(b)];
  return pts.filter((p, i) => i === 0 || p.x !== pts[i - 1].x || p.y !== pts[i - 1].y);
}
const route = (a: UV, b: UV) => roundCorners(corners(a, b), 18);

const EDGE_FLOW: Partial<Record<EdgeKind, { kind: FlowKind; back?: FlowKind }>> = {
  data: { kind: 'data' },
  request: { kind: 'req', back: 'res' },
  config: { kind: 'cfg' },
  tasks: { kind: 'task' },
};

type Particle = {
  el: SVGGElement;
  tr: Track;
  start: number;
  dur: number;
  stop: number;
  ease: boolean;
  parked?: boolean;
  done?: (end: Pt) => void;
};
type Emitter = { from: string; to: string; kind: FlowKind; back?: FlowKind; fate: Fate; every: number; next: number; speed: number; held: number };

function Arrows({ pts }: { pts: Pt[] }) {
  return (
    <>
      {pts.slice(1).map((b, i) => {
        const a = pts[i];
        if (Math.hypot(b.x - a.x, b.y - a.y) < 70) return null;
        const deg = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
        return <path key={i} className="arrow" d="M-6 -5 L6 0 L-6 5 Z" transform={`translate(${(a.x + b.x) / 2} ${(a.y + b.y) / 2}) rotate(${deg})`} />;
      })}
    </>
  );
}

export function Scene(props: {
  scene: GraphScene;
  selected: string;
  onSelect: (id: string) => void;
  journey?: GraphJourney;
  stepIndex: number;
  exiting?: string;
  /** Blocks an area uses; the rest fade when no journey plays. */
  focus?: Set<string>;
  /** Pixels the docked story card covers at the bottom; the camera keeps blocks out of it. */
  reserveBottom?: number;
  /** Paused mid-step: packets hold their place and resume from there. */
  frozen?: boolean;
  /** The shapes on this map and what they mean, for the legend. */
  kinds?: { kind: Kind; label: string }[];
  /** Product areas drawn as a floor under the blocks they own. */
  regions?: { id: string; title: string; color: string; nodes: string[] }[];
}) {
  const { scene, selected, onSelect, journey, stepIndex, exiting, focus, reserveBottom = 0, frozen = false, kinds = [], regions = [] } = props;
  const [legendOpen, setLegendOpen] = useState(false);
  const frozenRef = useRef(frozen);
  frozenRef.current = frozen;
  const beat = journey?.steps[stepIndex];
  const fx = useMemo(() => settle(scene.nodes, journey?.steps, journey ? stepIndex : -1), [scene, journey, stepIndex]);

  const geo = useMemo(() => {
    const byId = new Map(scene.nodes.map((n) => [n.id, n]));
    const base = new Map(scene.nodes.map((n) => [n.id, n.at as UV]));
    const every: Pt[] = scene.nodes.map((n) => project(n.at));
    for (const j of scene.journeys) for (const st of j.steps) for (const uv of Object.values(st.move ?? {})) every.push(project(uv));
    const xs = every.map((p) => p.x);
    const ys = every.map((p) => p.y);
    const box = { x0: Math.min(...xs) - 190, x1: Math.max(...xs) + 190, y0: Math.min(...ys) - 150, y1: Math.max(...ys) + 90 };
    return { byId, base, box };
  }, [scene]);

  const targetUV = (id: string): UV => fx.move[id] ?? geo.base.get(id)!;
  const uvCur = useRef(new Map<string, UV>());
  const uvTarget = useRef(new Map<string, UV>());
  for (const n of scene.nodes) uvTarget.current.set(n.id, targetUV(n.id));
  const at = (id: string): UV => uvCur.current.get(id) ?? targetUV(id);
  const pos = (id: string) => project(at(id));

  const svgRef = useRef<SVGSVGElement>(null);
  const camRef = useRef<SVGGElement>(null);
  const [hover, setHover] = useState<string>();
  /** Set while the viewer has panned or zoomed by hand; null means the camera follows the story. */
  const manualRef = useRef<{ x: number; y: number; z: number } | null>(null);
  const [viewZ, setViewZ] = useState<number | null>(null);
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const justDragged = useRef(false);
  const pktRef = useRef<SVGGElement>(null);
  const [size, setSize] = useState({ w: 1000, h: 700 });

  useLayoutEffect(() => {
    const el = svgRef.current!;
    const measure = () => setSize({ w: el.clientWidth || 1000, h: el.clientHeight || 700 });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const { box } = geo;
  // Keep the title band and, during a story, the caption band clear of blocks.
  const reserve = Math.max(70, reserveBottom + 40);
  // Cap the zoom so a two-step workflow does not fill the screen with giant blocks.
  const fitZ = Math.min(1.25, size.w / (box.x1 - box.x0), (size.h - reserve - 60) / (box.y1 - box.y0));
  const fit = { x: (box.x0 + box.x1) / 2, y: (box.y0 + box.y1) / 2 + (reserve - 70) / 2 / fitZ - 35 / fitZ, z: fitZ };
  const zoomOf = (z: number) => Math.min(2.6, Math.max(0.6, 1 / z));

  const stepNode = beat?.id;
  const prevNode = journey && stepIndex > 0 ? journey.steps[stepIndex - 1].id : undefined;
  const hasHop = !!(prevNode && stepNode && prevNode !== stepNode && !beat?.flows);
  const target = (() => {
    const into = exiting && project(targetUV(exiting));
    if (into) return { x: into.x, y: into.y - 30, z: fitZ * 2.6 };
    if (stepNode) {
      const a = project(targetUV(hasHop ? prevNode! : stepNode));
      const b = project(targetUV(stepNode));
      const focus = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      // A narrow screen cannot show the whole map at a readable size, so it follows the step instead.
      const pull = size.w < 600 ? 1 : 0.12;
      const z = size.w < 600 ? Math.max(fitZ * 1.03, Math.min(0.75, fitZ * 2.4)) : fitZ * 1.03;
      return { x: fit.x + (focus.x - fit.x) * pull, y: fit.y + (focus.y - fit.y) * pull + (size.w < 600 ? (reserve - 70) / 2 / z : 0), z };
    }
    return fit;
  })();
  const targetRef = useRef(target);
  targetRef.current = target;
  const sizeRef = useRef(size);
  sizeRef.current = size;
  const camCur = useRef<{ x: number; y: number; z: number } | null>(null);
  const zNow = viewZ ?? target.z;
  const k = zoomOf(zNow);
  const zoomedOut = zNow < fitZ * 0.8;

  const setManual = (m: { x: number; y: number; z: number }) => {
    manualRef.current = m;
    setViewZ(m.z);
  };
  const resetView = () => {
    manualRef.current = null;
    setViewZ(null);
  };
  const zoomBy = (factor: number, sx?: number, sy?: number) => {
    const cur = camCur.current ?? target;
    const { w, h } = sizeRef.current;
    const z = Math.min(fitZ * 5, Math.max(fitZ * 0.5, (manualRef.current ?? cur).z * factor));
    const base = manualRef.current ?? cur;
    const px = sx ?? w / 2;
    const py = sy ?? h / 2;
    // Keep the world point under the cursor still while zooming.
    const wx = base.x + (px - w / 2) / base.z;
    const wy = base.y + (py - h / 2) / base.z;
    setManual({ x: wx - (px - w / 2) / z, y: wy - (py - h / 2) / z, z });
  };

  useEffect(() => {
    const el = svgRef.current!;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      zoomBy(Math.exp(-e.deltaY * 0.0015), e.clientX - r.left, e.clientY - r.top);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input, textarea, select')) return;
      if (e.key === '+' || e.key === '=') zoomBy(1.25);
      else if (e.key === '-' || e.key === '_') zoomBy(0.8);
      else if (e.key === '0') resetView();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // A new story recenters; a new beat keeps the viewer's zoom but pans if the action is off screen.
  useEffect(resetView, [journey?.id]);
  useEffect(() => {
    const m = manualRef.current;
    if (!m || !stepNode) return;
    const p = project(targetUV(stepNode));
    const { w, h } = sizeRef.current;
    if (Math.abs(p.x - m.x) * m.z > w * 0.38 || Math.abs(p.y - m.y) * m.z > h * 0.38) setManual({ ...m, x: p.x, y: p.y });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stepIndex]);

  const touches = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<number | null>(null);
  const spread = () => {
    const [a, b] = [...touches.current.values()];
    return { d: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  };
  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (touches.current.size === 2) {
      pinch.current = spread().d;
      if (drag.current) drag.current.moved = true;
      for (const id of touches.current.keys()) {
        try {
          svgRef.current?.setPointerCapture(id);
        } catch {
          /* that finger already lifted */
        }
      }
      return;
    }
    drag.current = { x: e.clientX, y: e.clientY, moved: false };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (touches.current.has(e.pointerId)) touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch.current !== null && touches.current.size >= 2) {
      const s = spread();
      const r = svgRef.current!.getBoundingClientRect();
      if (pinch.current > 0) zoomBy(s.d / pinch.current, s.x - r.left, s.y - r.top);
      pinch.current = s.d;
      return;
    }
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    // Clicks wobble a few pixels; only a clear movement starts a pan.
    if (!d.moved && Math.hypot(dx, dy) < 9) return;
    if (!d.moved) {
      d.moved = true;
      svgRef.current?.setPointerCapture(e.pointerId);
      svgRef.current?.classList.add('dragging');
    }
    d.x = e.clientX;
    d.y = e.clientY;
    const base = manualRef.current ?? camCur.current ?? target;
    const next = { x: base.x - dx / base.z, y: base.y - dy / base.z, z: base.z };
    manualRef.current = next;
    if (camCur.current) Object.assign(camCur.current, next);
    if (viewZ !== next.z) setViewZ(next.z);
  };
  const onPointerUp = (e: React.PointerEvent) => {
    touches.current.delete(e.pointerId);
    if (pinch.current !== null) {
      if (touches.current.size < 2) pinch.current = null;
      // The finger left on the glass keeps panning from where it is now.
      const [rest] = [...touches.current.values()];
      drag.current = rest ? { ...rest, moved: true } : drag.current;
      if (rest) return;
    }
    svgRef.current?.classList.remove('dragging');
    justDragged.current = !!drag.current?.moved;
    drag.current = null;
    setTimeout(() => (justDragged.current = false), 0);
  };
  const pick = (id: string) => {
    if (!justDragged.current) onSelect(id);
  };

  const reduced = useMemo(() => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches, []);
  const particles = useRef<Particle[]>([]);
  const emitters = useRef<Emitter[]>([]);
  const visibleRef = useRef(fx.visible);
  visibleRef.current = fx.visible;
  const crowdRef = useRef(fx.crowd);
  crowdRef.current = fx.crowd;
  /** Where each member of a crowd stands: a fan to the left of its block. */
  const crowdPts = (id: string, n: number): Pt[] => {
    const b = project(at(id));
    return Array.from({ length: n }, (_, k) => {
      const t = n === 1 ? 0.5 : k / (n - 1);
      const a = Math.PI * (0.55 + 0.9 * t);
      return { x: b.x + Math.cos(a) * 175, y: b.y + Math.sin(a) * 80 + 40 };
    });
  };
  const crowdTurn = useRef(0);

  const spawn = (tr: Track, cls: string, dur: number, opts: { ease?: boolean; stop?: number; trail?: number; parked?: boolean; done?: (end: Pt) => void } = {}) => {
    const layer = pktRef.current;
    if (!layer || tr.length < 1) return;
    const trail = opts.trail ?? 0;
    const el = document.createElementNS(SVG_NS, 'g');
    el.setAttribute('class', `pkt ${cls}`);
    for (let i = trail; i >= 0; i--) {
      const c = document.createElementNS(SVG_NS, 'circle');
      c.setAttribute('r', String(i === 0 ? (trail ? 7.5 : 4.8) : 6.2 - i * 1.2));
      if (i) c.setAttribute('opacity', String(0.55 - i * 0.12));
      el.appendChild(c);
    }
    layer.appendChild(el);
    particles.current.push({ el, tr, start: performance.now(), dur: dur * 1000, stop: opts.stop ?? 1, ease: !!opts.ease, parked: opts.parked, done: opts.done });
  };

  const effect = (p: Pt, kind: 'ok' | 'spot' | 'fail' | 'tick', s = 1) => {
    const layer = pktRef.current;
    if (!layer) return;
    const g = document.createElementNS(SVG_NS, 'g');
    g.setAttribute('class', `fx fx--${kind}`);
    g.setAttribute('transform', `translate(${p.x} ${p.y})`);
    g.innerHTML =
      kind === 'fail'
        ? '<circle class="fx-ring" r="13"></circle><path class="fx-x" d="M-5 -5 L5 5 M5 -5 L-5 5"></path>'
        : kind === 'tick'
          ? '<circle class="fx-ring" r="9"></circle>'
          : `<ellipse class="fx-ring" rx="${64 * s}" ry="${32 * s}"></ellipse>`;
    g.firstElementChild?.addEventListener('animationend', () => g.remove());
    layer.appendChild(g);
  };
  const bump = (id: string) => {
    const body = svgRef.current?.querySelector<SVGGElement>(`[data-id="${id}"] .body`);
    if (!body) return;
    body.classList.remove('bump');
    void body.getBoundingClientRect();
    body.classList.add('bump');
  };
  const arrive = (id: string, kind: 'ok' | 'spot') => {
    effect(project(at(id)), kind, geo.byId.get(id)?.size ?? 1);
    bump(id);
  };

  const fire = (em: Emitter, ticks: boolean) => {
    // From a crowd, each packet leaves from one of its members, in turn; to a crowd, it lands on one.
    const fromCrowd = crowdRef.current[em.from] ?? 0;
    const toCrowd = crowdRef.current[em.to] ?? 0;
    let pts = route(at(em.from), at(em.to));
    if (fromCrowd > 1) pts = [crowdPts(em.from, fromCrowd)[crowdTurn.current++ % fromCrowd], ...pts];
    if (toCrowd > 1) pts = [...pts, crowdPts(em.to, toCrowd)[crowdTurn.current++ % toCrowd]];
    const tr = track(pts);
    const dur = tr.length / em.speed;
    const cls = `pkt--${em.kind}`;
    const fate: Fate = em.fate === 'held' && em.held >= 7 ? 'drop' : em.fate;
    switch (fate) {
      case 'fail':
        spawn(tr, cls, dur * 0.86, { stop: 0.86, done: (end) => effect(end, 'fail') });
        break;
      case 'drop':
        spawn(tr, `${cls} pkt--drop`, dur * 0.6, { stop: 0.6 });
        break;
      case 'held': {
        const slot = em.held++;
        const stop = Math.max(0.15, 1 - (34 + slot * 15) / tr.length);
        spawn(tr, cls, dur * stop, { stop, parked: true });
        break;
      }
      case 'retry':
        spawn(tr, cls, dur, {
          done: (end) => {
            effect(end, 'fail');
            setTimeout(() => spawn(track(route(at(em.from), at(em.to))), `${cls} pkt--retry`, dur, { done: (e2) => effect(e2, 'tick') }), 450);
          },
        });
        break;
      default:
        spawn(tr, cls, dur, {
          done: em.back
            ? () => setTimeout(() => spawn(track(route(at(em.to), at(em.from))), `pkt--${em.back}`, dur), 260)
            : ticks
              ? (end) => effect(end, 'tick')
              : undefined,
        });
    }
  };
  const ticksRef = useRef(false);
  ticksRef.current = !!beat?.flows;

  // One loop drives the camera, gliding blocks and every packet, so React never renders per frame.
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const frame = (now: number) => {
      const rawMs = now - last;
      const dt = Math.min(0.05, rawMs / 1000);
      last = now;
      const t = manualRef.current ?? targetRef.current;
      const cur = (camCur.current ??= { x: t.x, y: t.y + 40 / t.z, z: t.z * 0.82 });
      if (reduced) Object.assign(cur, t);
      else {
        cur.x = approach(cur.x, t.x, dt, 5.5);
        cur.y = approach(cur.y, t.y, dt, 5.5);
        cur.z = approach(cur.z, t.z, dt, 5.5);
      }
      const { w, h } = sizeRef.current;
      camRef.current?.setAttribute('transform', `translate(${w / 2} ${h / 2}) scale(${cur.z}) translate(${-cur.x} ${-cur.y})`);

      let moving = false;
      const root = svgRef.current;
      for (const [id, tgt] of uvTarget.current) {
        const c = uvCur.current.get(id);
        if (!c) {
          uvCur.current.set(id, [tgt[0], tgt[1]]);
          continue;
        }
        if (Math.abs(c[0] - tgt[0]) + Math.abs(c[1] - tgt[1]) < 0.002) continue;
        moving = true;
        c[0] = reduced ? tgt[0] : approach(c[0], tgt[0], dt, 4.5);
        c[1] = reduced ? tgt[1] : approach(c[1], tgt[1], dt, 4.5);
        const p = project(c);
        root?.querySelectorAll<SVGGraphicsElement>(`[data-at="${id}"]`).forEach((el) => {
          const dx = Number(el.dataset.dx ?? 0);
          const dy = Number(el.dataset.dy ?? 0);
          if (el.tagName === 'foreignObject') {
            el.setAttribute('x', String(p.x + dx));
            el.setAttribute('y', String(p.y + dy));
          } else el.setAttribute('transform', `translate(${p.x + dx} ${p.y + dy}) scale(${el.dataset.s ?? 1})`);
        });
        root?.querySelectorAll<SVGPathElement>(`[data-from="${id}"] > path:first-child, [data-to="${id}"] > path:first-child`).forEach((el) => {
          const g = el.parentElement!;
          el.setAttribute('d', toPath(route(at(g.dataset.from!), at(g.dataset.to!))));
        });
      }
      root?.classList.toggle('moving', moving);

      if (frozenRef.current) {
        // Hold every packet where it is: push its clock forward by the time spent paused.
        for (const p of particles.current) p.start += rawMs;
        for (const em of emitters.current) em.next += rawMs;
        raf = requestAnimationFrame(frame);
        return;
      }
      for (const em of emitters.current) {
        if (now < em.next) continue;
        if (!visibleRef.current.has(em.from) || !visibleRef.current.has(em.to)) continue;
        em.next = now + em.every * (0.75 + Math.random() * 0.5);
        fire(em, ticksRef.current);
      }
      particles.current = particles.current.filter((p) => {
        const f = Math.min(1, (now - p.start) / p.dur);
        const kids = p.el.children;
        for (let i = 0; i < kids.length; i++) {
          const g = Math.max(0, f - (kids.length - 1 - i) * 0.035);
          const pt = pointAt(p.tr, (p.ease ? easeInOut(g) : g) * p.stop);
          kids[i].setAttribute('cx', pt.x.toFixed(1));
          kids[i].setAttribute('cy', pt.y.toFixed(1));
        }
        if (f < 1) return true;
        if (p.parked) {
          p.el.classList.add('pkt--held');
          return true;
        }
        if (p.el.classList.contains('pkt--drop')) {
          p.el.classList.add('gone');
          setTimeout(() => p.el.remove(), 400);
        } else p.el.remove();
        p.done?.(pointAt(p.tr, p.stop));
        return false;
      });
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Rebuild the flows whenever the scene, journey or beat changes.
  useEffect(() => {
    for (const p of particles.current) p.el.remove();
    particles.current = [];
    emitters.current = [];
    if (reduced) return;
    const now = performance.now();
    const add = (from: string, to: string, kind: FlowKind, fate: Fate, every: number, speed: number, back?: FlowKind, delay = 0) =>
      emitters.current.push({ from, to, kind, back, fate, every, next: now + delay, speed, held: 0 });

    if (!journey) {
      for (const e of scene.edges) {
        const f = EDGE_FLOW[e.kind];
        if (!f || (focus && (!focus.has(e.from) || !focus.has(e.to)))) continue;
        const len = track(route(at(e.from), at(e.to))).length;
        const every = Math.max(1100, (len / 90) * 650);
        add(e.from, e.to, f.kind, 'ok', every, 90, f.back, 400 + Math.random() * every);
      }
      return;
    }
    if (!beat) return;
    if (beat.flows || !hasHop) {
      for (const f of beat.flows ?? []) add(f.from, f.to, f.kind ?? 'data', f.fate ?? 'ok', 1000 / (f.rate ?? 1.4), 150, undefined, 250 + Math.random() * 300);
      const t = setTimeout(() => arrive(beat.id, 'spot'), 160);
      return () => clearTimeout(t);
    }
    const hop = track(route(at(prevNode!), at(beat.id)));
    spawn(hop, 'pkt--data pkt--comet', Math.min(1.5, Math.max(0.75, hop.length / 320)), {
      ease: true,
      trail: 3,
      done: () => {
        arrive(beat.id, 'ok');
        add(prevNode!, beat.id, 'data', 'ok', 520, 170, undefined, 300);
      },
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [geo, journey, stepIndex, reduced, focus]);

  const onJourney = new Set(journey?.steps.flatMap((s) => [s.id, ...(s.flows ?? []).flatMap((f) => [f.from, f.to]), ...(s.show ?? [])]));
  const dim = (id: string) => (journey !== undefined ? !onJourney.has(id) : focus ? !focus.has(id) : false);
  const nodes = scene.nodes.filter((n) => fx.visible.has(n.id));
  const depth = (id: string) => targetUV(id)[0] + targetUV(id)[1];
  const order = [...nodes].sort((a, b) => depth(a.id) - depth(b.id));
  const edges = scene.edges.filter((e) => fx.visible.has(e.from) && fx.visible.has(e.to));
  const sel = geo.byId.get(selected);
  const selPt = sel && fx.visible.has(sel.id) ? project(targetUV(sel.id)) : undefined;
  const hopD = hasHop ? toPath(route(targetUV(prevNode!), targetUV(stepNode!))) : undefined;
  const legend = new Set<string>(scene.edges.map((e) => e.kind));
  for (const f of beat?.flows ?? []) legend.add(f.kind === 'req' ? 'request' : (f.kind ?? 'data'));
  const numbered = !journey?.kind || journey.kind === 'path';

  return (
    <div className="scene-wrap">
      <svg
        ref={svgRef}
        className="scene"
        role="img"
        aria-label={scene.title}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        <g ref={camRef}>
          <g className={`world${exiting ? ' out' : ''}`}>
            <rect x={box.x0 - 3000} y={box.y0 - 3000} width={box.x1 - box.x0 + 6000} height={box.y1 - box.y0 + 6000} fill="url(#iso)" />

            {regions.map((r) => {
              const uvs = r.nodes.filter((id) => fx.visible.has(id)).map(targetUV);
              if (!uvs.length) return null;
              const pad = 0.8;
              const u0 = Math.min(...uvs.map((x) => x[0])) - pad, u1 = Math.max(...uvs.map((x) => x[0])) + pad;
              const v0 = Math.min(...uvs.map((x) => x[1])) - pad, v1 = Math.max(...uvs.map((x) => x[1])) + pad;
              const c = [project([u0, v0]), project([u1, v0]), project([u1, v1]), project([u0, v1])];
              const t = project([u0, v1 - 0.35]);
              return (
                <g key={`region-${r.id}`} className={`region${dim(r.nodes[0]) ? ' off' : ''}`} style={{ '--region': r.color } as React.CSSProperties}>
                  <polygon points={c.map((p) => `${p.x},${p.y}`).join(' ')} />
                  <text transform={`translate(${t.x} ${t.y}) rotate(-26.565)`} dy={-7}>{r.title}</text>
                </g>
              );
            })}

            {nodes.map((n) => {
              const p = pos(n.id);
              const on = n.id === selected;
              const st = fx.state[n.id];
              return (
                <path
                  key={`pad-${n.id}`}
                  data-at={n.id}
                  data-s={n.size ?? 1}
                  className={`pad${on ? ' on' : ''}${st ? ` st-${st}` : ''}${dim(n.id) ? ' off' : ''}`}
                  transform={`translate(${p.x} ${p.y}) scale(${n.size ?? 1})`}
                  d="M0 -36 L72 0 L0 36 L-72 0 Z"
                  style={on || st ? undefined : { fill: `${KINDS[n.kind].color}55` }}
                />
              );
            })}

            {edges.map((e) => (
              <g
                key={`${e.from}-${e.to}`}
                data-from={e.from}
                data-to={e.to}
                className={`edge edge--${e.kind}${e.change ? ` chg-${e.change}` : ''}${dim(e.from) || dim(e.to) ? ' off' : ''}${beat?.flows?.some((f) => (f.from === e.from && f.to === e.to) || (f.from === e.to && f.to === e.from)) ? ' live' : ''}`}
              >
                <path d={toPath(route(at(e.from), at(e.to)))} />
                <Arrows pts={corners(targetUV(e.from), targetUV(e.to))} />
              </g>
            ))}

            {hopD && (
              <g key={`hop-${stepIndex}`} className="hop">
                <path className="hop-glow" d={hopD} />
                <path className="hop-line" d={hopD} pathLength={1} />
              </g>
            )}

            <g ref={pktRef} />

            {selPt && sel && <ellipse key={selected} className="ping" cx={selPt.x} cy={selPt.y} rx={66 * (sel.size ?? 1)} ry={33 * (sel.size ?? 1)} />}

            {Object.entries(fx.crowd)
              .filter(([id, n]) => n > 1 && fx.visible.has(id))
              .flatMap(([id, n]) => {
                const kind = geo.byId.get(id)?.kind === 'client' ? 'client' : 'person';
                return crowdPts(id, n).map((p, k) => (
                  <g key={`crowd-${id}-${k}`} className={`crowd-member${dim(id) ? ' off' : ''}`} transform={`translate(${p.x} ${p.y}) scale(0.56)`}>
                    <g className="rise" style={{ animationDelay: `${k * 0.16}s` }}>
                      <ellipse className="shadow" cx={4} cy={10} rx={40} ry={18} />
                      <use href={`#a-${kind}`} />
                    </g>
                  </g>
                ));
              })}

            {order.map((n, i) => {
              const p = pos(n.id);
              const st = fx.state[n.id];
              return (
                <g
                  key={n.id}
                  data-id={n.id}
                  data-at={n.id}
                  data-s={n.size ?? 1}
                  transform={`translate(${p.x} ${p.y}) scale(${n.size ?? 1})`}
                  className={`node${dim(n.id) ? ' off' : ''}${n.id === selected ? ' on' : ''}${st ? ` st-${st}` : ''}${n.change ? ` chg-${n.change}` : ''}`}
                  onClick={() => pick(n.id)}
                  onMouseEnter={() => setHover(n.id)}
                  onMouseLeave={() => setHover((h) => (h === n.id ? undefined : h))}
                >
                  <path className="hit" d="M0 -118 L74 -82 L74 0 L0 38 L-74 0 L-74 -82 Z" />
                  <ellipse className="shadow" cx={4} cy={10} rx={46} ry={21} />
                  {st && <ellipse className="st-ring" cx={0} cy={0} rx={60} ry={30} />}
                  {n.change && <ellipse className="chg-ring" cx={0} cy={0} rx={64} ry={32} />}
                  <g className="rise" style={{ animationDelay: `${0.12 + i * 0.035}s` }}>
                    <g className="body">
                      <use href={`#a-${n.kind}`} />
                    </g>
                  </g>
                </g>
              );
            })}

            {nodes.map((n) => {
              const v = fx.fill[n.id];
              if (v === undefined) return null;
              const p = pos(n.id);
              const s = n.size ?? 1;
              const tone = v >= 0.85 ? 'bad' : v >= 0.6 ? 'warn' : 'good';
              return (
                <g key={`gauge-${n.id}`} className={`gauge tone-${tone}`} data-at={n.id} data-dx={52 * s} data-dy={-78 * s} transform={`translate(${p.x + 52 * s} ${p.y - 78 * s}) scale(1)`}>
                  <rect className="g-bg" width={14} height={64} rx={4} />
                  <rect className="g-fill" x={2} y={2} width={10} height={60} rx={3} style={{ transform: `scaleY(${Math.max(0.02, v)})` }} />
                  <text x={20} y={10}>
                    {Math.round(v * 100)}%
                  </text>
                </g>
              );
            })}

            {nodes.map((n, i) => {
              const p = pos(n.id);
              const s = n.size ?? 1;
              const on = n.id === selected;
              const step = journey?.steps.findIndex((st) => st.id === n.id) ?? -1;
              const badge = fx.badges[n.id];
              // Hierarchy: the story's blocks get full labels, the rest stay quiet until hovered.
              const tier = on || n.id === hover || n.id === stepNode ? 'prime' : journey ? (dim(n.id) ? 'hidden' : 'prime') : zoomedOut ? 'hidden' : 'quiet';
              return (
                <g key={`l-${n.id}`}>
                  {/* Labels scale with SVG transforms only: Safari ignores the camera zoom for HTML that has its own CSS transform. */}
                  <g
                    className={`lbl tier-${tier}${dim(n.id) ? ' off' : ''}`}
                    data-at={n.id}
                    data-dy={36 * s}
                    data-s={k}
                    transform={`translate(${p.x} ${p.y + 36 * s}) scale(${k})`}
                    style={{ animationDelay: `${0.35 + i * 0.03}s` }}
                  >
                  <foreignObject x={-160} y={0} width={320} height={40}>
                    <div className="label-row">
                      <button className={`pill${on ? ' on' : ''}${s < 1 ? ' s' : ''}`} onClick={() => pick(n.id)} onMouseEnter={() => setHover(n.id)} onMouseLeave={() => setHover(undefined)} aria-pressed={on}>
                        {step >= 0 && numbered ? <span className="num">{step + 1}</span> : <span className="kd" style={{ background: KINDS[n.kind].color }} />}
                        {n.short}
                        {n.change && <span className={`chg-tag chg-${n.change}`}>{n.change === 'added' ? 'new' : n.change}</span>}
                      </button>
                    </div>
                  </foreignObject>
                  </g>
                  {badge && (
                    <g className="badge-fo" data-at={n.id} data-dx={38 * s} data-dy={-96 * s} data-s={k} transform={`translate(${p.x + 38 * s} ${p.y - 96 * s}) scale(${k})`}>
                      <g key={badge.text} className="badge-pop">
                        <foreignObject x={0} y={0} width={320} height={40}>
                          <div className="label-row start">
                            <span className={`badge tone-${badge.tone}`}>{badge.text}</span>
                          </div>
                        </foreignObject>
                      </g>
                    </g>
                  )}
                </g>
              );
            })}
          </g>
        </g>
      </svg>
      <div className="view-ctl" role="toolbar" aria-label="View">
        <button className="icon-b" onClick={() => zoomBy(0.8)} aria-label="Zoom out" data-tip="Zoom out" data-tip-keys="− scroll">
          <Icon name="minus" />
        </button>
        <span className="zoom-pct" aria-live="polite">{Math.round((zNow / fitZ) * 100)}%</span>
        <button className="icon-b" onClick={() => zoomBy(1.25)} aria-label="Zoom in" data-tip="Zoom in" data-tip-keys="+ scroll">
          <Icon name="plus" />
        </button>
        <span className="sep" aria-hidden="true" />
        <button className="icon-b" onClick={resetView} aria-label="Fit to screen" data-tip="Fit everything on screen" data-tip-keys="0">
          <Icon name="fit" />
        </button>
        <button className="icon-b" onClick={() => setLegendOpen((o) => !o)} aria-expanded={legendOpen} aria-label="What the shapes and dots mean" data-tip={legendOpen ? undefined : 'What the shapes and dots mean'}>
          <Icon name="legend" />
        </button>
      </div>
      {legendOpen && (
        <div className="legend-pop" role="dialog" aria-label="What the shapes and dots mean">
          <div className="legend-head">
            <span>What things mean</span>
            <button className="icon-b sm" onClick={() => setLegendOpen(false)} aria-label="Close">
              <Icon name="close" size={16} />
            </button>
          </div>
          <ul className="legend-kinds">
            {kinds.map(({ kind, label }) => (
              <li key={kind}>
                <KindSwatch kind={kind} />
                {label}
              </li>
            ))}
          </ul>
          <ul className="flow-legend" aria-label="What the moving dots mean">
            {legend.has('request') && (
              <>
                <li><span className="dot pkt--req" />request</li>
                <li><span className="dot pkt--res" />answer</li>
              </>
            )}
            {legend.has('data') && <li><span className="dot pkt--data" />data</li>}
            {legend.has('config') && <li><span className="dot pkt--cfg" />settings</li>}
            {legend.has('tasks') && <li><span className="dot pkt--task" />jobs</li>}
            {legend.has('starts') && <li><span className="dash" />starts a workflow</li>}
            {beat?.flows?.some((f) => f.fate === 'fail' || f.fate === 'retry') && <li><Icon name="close" size={13} className="x" />failed</li>}
            {beat?.flows?.some((f) => f.fate === 'held') && <li><span className="dot pkt--data held" />waiting</li>}
          </ul>
        </div>
      )}
    </div>
  );
}
