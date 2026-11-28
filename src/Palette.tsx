import { useEffect, useMemo, useRef, useState } from 'react';
import { KINDS, KindSwatch } from './Assets.tsx';
import { Icon } from './Icon.tsx';
import type { Graph, Kind } from './types.ts';

/** `journey: null` opens the map with no journey playing. */
export type Target = { scene: string; journey?: string | null; node?: string; area?: string };

type Item = {
  key: string;
  group: 'Start here' | 'Journeys' | 'What can go wrong' | 'How it is handled' | 'Blocks' | 'Maps' | 'Workflows' | 'Steps' | 'Areas';
  title: string;
  hint: string;
  kind?: Kind;
  tone?: 'bad' | 'good';
  haystack: string;
  target: Target;
};

const GROUP_ORDER: Item['group'][] = ['Start here', 'Areas', 'Maps', 'Journeys', 'What can go wrong', 'How it is handled', 'Workflows', 'Blocks', 'Steps'];
const PER_GROUP = 6;

function buildIndex(graph: Graph): Item[] {
  const areaTitle = (id?: string) => graph.areas.find((a) => a.id === id)?.title ?? '';
  const items: Item[] = [];
  for (const a of graph.areas)
    items.push({ key: `area:${a.id}`, group: 'Areas', title: a.title, hint: a.blurb, haystack: `${a.title} ${a.blurb}`, target: { scene: 'system', area: a.id } });
  for (const s of graph.scenes) {
    const isWorkflow = s.level === 'workflow';
    if (s.level === 'pipeline')
      items.push({ key: `map:${s.id}`, group: 'Maps', title: s.title, hint: `${areaTitle(s.area) || 'Map'} · ${s.subtitle}`, haystack: `${s.title} ${s.subtitle} ${areaTitle(s.area)}`, target: { scene: s.id } });
    if (isWorkflow)
      items.push({
        key: `wf:${s.id}`,
        group: 'Workflows',
        title: s.title,
        hint: `${areaTitle(s.area) || 'Workflow'} · ${s.nodes.length} steps`,
        kind: 'workflow',
        haystack: `${s.title} ${s.subtitle} ${s.workflow ?? ''} ${areaTitle(s.area)}`,
        target: { scene: s.id },
      });
    for (const j of s.journeys) {
      if (isWorkflow && j.id === 'run') continue;
      const group = j.kind === 'problem' ? 'What can go wrong' : j.kind === 'fix' ? 'How it is handled' : 'Journeys';
      items.push({
        key: `j:${s.id}:${j.id}`,
        group,
        title: j.title,
        hint: `${j.version ? `${j.version === 'before' ? 'Before' : 'After'} the change · ` : ''}${j.trigger}${s.level === 'system' ? '' : ` · ${s.title}`}`,
        tone: j.kind === 'problem' ? 'bad' : j.kind === 'fix' ? 'good' : undefined,
        haystack: `${j.title} ${j.trigger} ${j.steps.map((st) => st.say).join(' ')} ${areaTitle(j.area)}`,
        target: { scene: s.id, journey: j.id },
      });
    }
    for (const n of s.nodes) {
      if (isWorkflow) {
        if (n.id === 'trigger') continue;
        items.push({
          key: `st:${s.id}:${n.id}`,
          group: 'Steps',
          title: n.title,
          hint: `Step in ${s.title}`,
          kind: n.kind,
          haystack: `${n.title} ${n.plain} ${s.title}`,
          target: { scene: s.id, node: n.id },
        });
        continue;
      }
      // A hidden block is reached through the first journey that shows it.
      const via = n.hidden ? s.journeys.find((j) => j.steps.some((st) => st.id === n.id || st.show?.includes(n.id))) : undefined;
      if (n.hidden && !via) continue;
      items.push({
        key: `n:${s.id}:${n.id}`,
        group: 'Blocks',
        title: n.title,
        hint: `${KINDS[n.kind].label}${via ? ` · in “${via.title}”` : ''}${s.level === 'system' ? '' : ` · on “${s.title}”`}`,
        kind: n.kind,
        haystack: `${n.title} ${n.short} ${n.plain} ${n.tech ?? ''}`,
        target: { scene: s.id, node: n.id, journey: via?.id },
      });
    }
  }
  return items;
}

/** Every query word must appear; titles that start with the query rank first. */
function score(item: Item, words: string[], q: string): number {
  const title = item.title.toLowerCase();
  const hay = item.haystack.toLowerCase();
  let s = 0;
  for (const w of words) {
    if (title.includes(w)) s += 4;
    else if (hay.includes(w)) s += 1;
    else return 0;
  }
  if (title.startsWith(q)) s += 6;
  if (words.every((w) => title.includes(w))) s += 5;
  if (title === q) s += 10;
  return s;
}

const RECENT_KEY = 'palette-recent';
function readRecent(): string[] {
  try {
    return JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]') as string[];
  } catch {
    return [];
  }
}

export function Palette({ graph, open, onClose, onGo }: { graph: Graph; open: boolean; onClose: () => void; onGo: (t: Target) => void }) {
  const index = useMemo(() => buildIndex(graph), [graph]);
  const [q, setQ] = useState('');
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) {
      setQ('');
      setActive(0);
      setTimeout(() => input.current?.focus(), 0);
    }
  }, [open]);

  const results = useMemo(() => {
    const query = q.trim().toLowerCase();
    if (!query) {
      const recent = readRecent()
        .map((k) => index.find((i) => i.key === k))
        .filter((i): i is Item => !!i)
        .map((i) => ({ ...i, group: 'Start here' as const, hint: `Recent · ${i.hint}` }));
      const starters = index
        .filter((i) => i.key.startsWith('j:system:') && !recent.some((r) => r.key === i.key))
        .slice(0, 4)
        .map((i) => ({ ...i, group: 'Start here' as const }));
      return [...recent.slice(0, 4), ...starters, ...index.filter((i) => i.group === 'Areas')];
    }
    const words = query.split(/\s+/);
    const scored = index.map((i) => ({ i, s: score(i, words, query) })).filter((x) => x.s > 0);
    scored.sort((a, b) => b.s - a.s);
    // Groups follow their best match, so the strongest hit is always on top.
    const groups = GROUP_ORDER.map((g) => scored.filter((x) => x.i.group === g)).filter((g) => g.length);
    groups.sort((a, b) => b[0].s - a[0].s);
    return groups.flatMap((g) => g.slice(0, PER_GROUP).map((x) => x.i));
  }, [q, index]);

  useEffect(() => setActive(0), [q]);
  useEffect(() => {
    list.current?.querySelector(`[data-i="${active}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  if (!open) return null;

  const go = (item: Item) => {
    try {
      localStorage.setItem(RECENT_KEY, JSON.stringify([item.key, ...readRecent().filter((k) => k !== item.key)].slice(0, 8)));
    } catch {
      /* private window: no recents */
    }
    onGo(item.target);
    onClose();
  };
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((a) => Math.min(results.length - 1, a + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((a) => Math.max(0, a - 1));
    } else if (e.key === 'Enter' && results[active]) go(results[active]);
    else if (e.key === 'Escape') onClose();
  };

  let lastGroup = '';
  return (
    <div className="palette-backdrop" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="palette" role="dialog" aria-modal="true" aria-label="Find anything">
        <div className="palette-input">
          <Icon name="search" />
          <input
            ref={input}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={onKey}
            placeholder="Find a journey, a problem, a block, a workflow or a step"
            aria-label="Search"
            aria-controls="palette-results"
            aria-activedescendant={results[active] ? `pi-${active}` : undefined}
          />
          <kbd>esc</kbd>
        </div>
        <div className="palette-results" id="palette-results" role="listbox" ref={list}>
          {results.length === 0 && <p className="palette-empty">Nothing matches “{q}”. Try a cloud, a table or a step name.</p>}
          {results.map((r, i) => {
            const head = r.group !== lastGroup ? r.group : undefined;
            lastGroup = r.group;
            return (
              <div key={`${r.key}-${i}`}>
                {head && <div className="palette-group">{head}</div>}
                <button
                  id={`pi-${i}`}
                  data-i={i}
                  role="option"
                  aria-selected={i === active}
                  className={`palette-item${i === active ? ' on' : ''}`}
                  onMouseMove={() => setActive(i)}
                  onClick={() => go(r)}
                >
                  <span className={`palette-icon${r.tone ? ` tone-${r.tone}` : ''}${r.group === 'Areas' || r.group === 'Maps' || r.group === 'Workflows' ? ' area' : ''}`}>
                    {r.kind ? (
                      <KindSwatch kind={r.kind} />
                    ) : (
                      <Icon name={r.group === 'Areas' ? 'diamond' : r.group === 'Maps' ? 'layers' : r.group === 'Workflows' ? 'workflow' : r.tone === 'bad' ? 'alert' : r.tone === 'good' ? 'shieldCheck' : 'route'} size={17} />
                    )}
                  </span>
                  <span className="palette-text">
                    <span className="palette-title">{r.title}</span>
                    <span className="palette-hint">{r.hint}</span>
                  </span>
                  {i === active && (
                    <kbd aria-label="Enter">
                      <Icon name="enter" size={12} />
                    </kbd>
                  )}
                </button>
              </div>
            );
          })}
        </div>
        <div className="palette-foot">
          <span>
            <kbd><Icon name="arrowUp" size={12} /></kbd>
            <kbd><Icon name="arrowDown" size={12} /></kbd> move
          </span>
          <span>
            <kbd><Icon name="enter" size={12} /></kbd> open
          </span>
          <span><kbd>ctrl</kbd><kbd>k</kbd> anytime</span>
        </div>
      </div>
    </div>
  );
}
