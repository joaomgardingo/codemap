import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Cell, DataSample, Frame, ResolvedAnchor } from './types.ts';
import { Icon } from './Icon.tsx';

const SQL_WORDS = /\b(SELECT|FROM|WHERE|JOIN|LEFT|INNER|ON|GROUP BY|ORDER BY|AS|AND|OR|CASE|WHEN|THEN|ELSE|END|INSERT|INTO|MERGE|USING|UPDATE|SET|DELETE|CREATE|OR REPLACE|VIEW|TABLE|UNION ALL|WITH|SUM|COUNT|IF|IN|NOT|NULL|LIMIT)\b/g;

function fmt(c: Cell): string {
  if (c === null) return 'null';
  if (typeof c === 'number') return Number.isInteger(c) ? String(c) : c.toFixed(2);
  return String(c);
}

/** Splits a line into plain text and highlighted tokens, without injecting HTML. */
function tint(line: string, kind: Frame['kind']): ReactNode {
  if (kind === 'sql') {
    const parts: ReactNode[] = [];
    let last = 0;
    for (const m of line.matchAll(SQL_WORDS)) {
      parts.push(line.slice(last, m.index), <span key={m.index} className="kw">{m[0]}</span>);
      last = (m.index ?? 0) + m[0].length;
    }
    parts.push(line.slice(last));
    return parts;
  }
  if (kind === 'json') {
    const m = /^(\s*)("[^"]+")(\s*:)(.*)$/.exec(line);
    if (m) return [m[1], <span key="k" className="key">{m[2]}</span>, m[3], <span key="v" className="val">{m[4]}</span>];
  }
  if (kind === 'log') {
    const lvl = /\b(ERROR|WARN(?:ING)?|INFO|DEBUG)\b/.exec(line);
    if (lvl) return [line.slice(0, lvl.index), <span key="l" className={`lvl lvl-${lvl[1].slice(0, 4).toLowerCase()}`}>{lvl[1]}</span>, line.slice(lvl.index + lvl[1].length)];
  }
  return line;
}

function Lines({ text, kind, delay, step = 0.06 }: { text: string; kind: Frame['kind']; delay: number; step?: number }) {
  return (
    <pre className={`frame-code kind-${kind}`}>
      {text.split('\n').map((l, i) => (
        <span key={i} className="code-line" style={{ animationDelay: `${delay + i * step}s` }}>
          {tint(l, kind)}
          {'\n'}
        </span>
      ))}
    </pre>
  );
}

function Body({ frame, delay, rowStep }: { frame: Frame; delay: number; rowStep: number }) {
  const hl = new Set(frame.highlight ?? []);
  switch (frame.kind) {
    case 'table':
      return (
        <div className="frame-scroll" data-scroll-hl>
          <table>
            <thead>
              <tr>
                {(frame.columns ?? []).map((c) => (
                  <th key={c} className={hl.has(c) ? 'hl' : undefined} style={{ animationDelay: `${delay}s` }}>
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {(frame.rows ?? []).map((r, i) => (
                <tr key={i} style={{ animationDelay: `${delay + 0.12 + i * rowStep}s` }}>
                  {r.map((c, j) => (
                    <td key={j} className={`${hl.has(frame.columns![j]) ? 'hl' : ''}${typeof c === 'number' ? ' n' : ''}`} style={{ animationDelay: `${delay + 0.25 + i * rowStep}s` }}>
                      {fmt(c)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    case 'chat':
      return (
        <div className="chat">
          {(frame.messages ?? []).map((m, i) => (
            <div key={i} className={`bubble from-${['person', 'assistant', 'tool', 'system'].includes(m.from) ? m.from : 'other'}`} style={{ animationDelay: `${delay + i * rowStep * 2}s` }}>
              <span className="who">{m.from === 'person' ? 'Person' : m.from === 'assistant' ? 'Assistant' : m.from === 'tool' ? 'Tool' : m.from === 'system' ? 'System' : m.from}</span>
              <span className="said">{m.text}</span>
            </div>
          ))}
        </div>
      );
    case 'email':
      return (
        <div className="mail" style={{ animationDelay: `${delay}s` }}>
          {frame.email?.from && (
            <div className="mail-row">
              <span>From</span>
              {frame.email.from}
            </div>
          )}
          {frame.email?.to && (
            <div className="mail-row">
              <span>To</span>
              {frame.email.to}
            </div>
          )}
          <div className="mail-subject">{frame.email?.subject}</div>
          <div className="mail-body">{frame.email?.body}</div>
        </div>
      );
    case 'chart': {
      const max = Math.max(1, ...(frame.series ?? []).map((p) => Math.abs(p.value)));
      return (
        <div className="bars">
          {(frame.series ?? []).map((p, i) => (
            <div key={p.label} className={`bar-row${hl.has(p.label) ? ' hl' : ''}`}>
              <span className="bar-label">{p.label}</span>
              <span className="bar-track">
                <span className="bar-fill" style={{ width: `${(Math.abs(p.value) / max) * 100}%`, animationDelay: `${delay + 0.1 + i * rowStep}s` }} />
              </span>
              <span className="bar-value">
                {frame.unit === '$' ? '$' : ''}
                {fmt(p.value)}
                {frame.unit && frame.unit !== '$' ? ` ${frame.unit}` : ''}
              </span>
            </div>
          ))}
        </div>
      );
    }
    case 'files':
      return (
        <ul className="files">
          {(frame.files ?? []).map((f, i) => (
            <li key={f.name} className={hl.has(f.name) ? 'hl' : undefined} style={{ animationDelay: `${delay + i * rowStep}s` }}>
              <svg width="14" height="16" viewBox="0 0 14 16" aria-hidden="true">
                <path d="M1 1h8l4 4v10H1z" fill="#fff" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
                <path d="M9 1v4h4" fill="none" stroke="currentColor" strokeWidth="1.5" />
              </svg>
              <span className="file-name">{f.name}</span>
              {f.note && <span className="file-note">{f.note}</span>}
              {f.size && <span className="file-size">{f.size}</span>}
            </li>
          ))}
        </ul>
      );
    case 'http': {
      const h = frame.http ?? {};
      const tone = h.status === undefined ? '' : h.status >= 500 ? 'bad' : h.status >= 400 ? 'warn' : 'good';
      return (
        <div className="http" style={{ animationDelay: `${delay}s` }}>
          <div className="http-line">
            {h.method && <span className="http-method">{h.method}</span>}
            {h.url && <span className="http-url">{h.url}</span>}
            {h.status !== undefined && <span className={`http-status ${tone}`}>{h.status}</span>}
          </div>
          {h.headers && (
            <div className="http-headers">
              {Object.entries(h.headers).map(([k, v]) => (
                <div key={k}>
                  <span>{k}:</span> {v}
                </div>
              ))}
            </div>
          )}
          {h.body && <Lines text={h.body} kind="json" delay={delay + 0.15} />}
        </div>
      );
    }
    default:
      return <Lines text={frame.text ?? ''} kind={frame.kind} delay={delay} />;
  }
}

const KIND_LABEL: Record<Frame['kind'], string> = { table: 'rows', sql: 'sql', json: 'json', text: 'text', chat: 'chat', email: 'email', chart: 'chart', files: 'files', http: 'http', log: 'log' };

function FrameView({ frame, side, delay, rowStep, label }: { frame: Frame; side: 'in' | 'out' | 'expected'; delay: number; rowStep: number; label?: string }) {
  const box = useRef<HTMLDivElement>(null);
  // Wide tables: bring the first changed column into view, it is the point of the example.
  useEffect(() => {
    const el = box.current?.querySelector<HTMLElement>('[data-scroll-hl]');
    const th = el?.querySelector<HTMLElement>('th.hl');
    if (el && th && th.offsetLeft + th.offsetWidth > el.clientWidth) el.scrollLeft = th.offsetLeft - 24;
  }, [frame]);
  return (
    <div className={`frame frame-${side}`} ref={box}>
      {label && <div className={`frame-verdict v-${side}`}>{label}</div>}
      <div className="frame-title">
        <span className={`frame-kind kind-${frame.kind}`}>{KIND_LABEL[frame.kind]}</span>
        <span className="frame-name">{frame.title}</span>
      </div>
      <Body frame={frame} delay={delay} rowStep={rowStep} />
    </div>
  );
}

export function SampleView({
  sample,
  links,
  wide,
  story,
}: {
  sample: DataSample<ResolvedAnchor>;
  links?: { editor?: string; web?: string; host?: string };
  wide?: boolean;
  /** Docked on the canvas: slower, row by row, so people can follow it. */
  story?: boolean;
}) {
  const [run, setRun] = useState(0);
  const rowStep = story ? 0.32 : 0.14;
  const inLen = Math.min(5, sample.input?.rows?.length ?? sample.input?.messages?.length ?? sample.input?.series?.length ?? sample.input?.files?.length ?? 3);
  const outDelay = sample.input ? (story ? 1.1 : 0.75) + inLen * rowStep : 0;
  const counter = !!sample.expected;
  return (
    <section className={`sample${wide ? ' wide' : ''}${story ? ' story' : ''}${counter ? ' counter' : ''}`} key={run} aria-label="Example data">
      {!story && (
        <header className="sample-head">
          <span className="sample-tag">Example values</span>
          <button className="sample-replay" onClick={() => setRun((r) => r + 1)} aria-label="Replay the example" data-tip="Replay">
            <Icon name="replay" size={16} />
          </button>
        </header>
      )}
      {!story && <p className="sample-caption">{sample.caption}</p>}
      <div className="sample-flowrow">
        {sample.input && <FrameView frame={sample.input} side="in" delay={0} rowStep={rowStep} />}
        {sample.input && (sample.output || sample.expected) && (
          <div className="sample-flow" aria-hidden="true">
            {[0, 1, 2].map((i) => (
              <span key={i} className="flow-dot" style={{ animationDelay: `${outDelay - 0.45 + i * 0.15}s` }} />
            ))}
          </div>
        )}
        <div className="sample-outs">
          {counter && sample.expected && <FrameView frame={sample.expected} side="expected" delay={outDelay} rowStep={rowStep} label="What you would expect" />}
          {sample.output && <FrameView frame={sample.output} side="out" delay={outDelay + (counter ? 0.6 : 0)} rowStep={rowStep} label={counter ? 'What actually happens' : undefined} />}
        </div>
      </div>
      {sample.code && !story && (
        <p className="sample-src">
          Shape from <code>{sample.code.file.split('/').slice(-2).join('/')}:{sample.code.line}</code>
          {links && (
            <>
              {' '}
              {links.editor && <a href={links.editor}>editor</a>}
              {links.web && (
                <>
                  {links.editor ? ' · ' : ''}
                  <a href={links.web} target="_blank" rel="noreferrer">
                    {links.host ?? 'Source'}
                  </a>
                </>
              )}
            </>
          )}
        </p>
      )}
    </section>
  );
}
