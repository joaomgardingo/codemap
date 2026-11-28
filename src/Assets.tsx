import type { Kind } from './types.ts';
import { KIND_IDS, SHAPE_CSS, SHAPE_VIEWBOX, shapeSvg } from './shapes.ts';

export { KINDS, KIND_GROUPS } from './shapes.ts';
export const INK = '#1E2230';

const SHAPES = Object.fromEntries(KIND_IDS.map((k) => [k, { __html: `<g class="cm-shape">${shapeSvg(k)}</g>` }])) as Record<Kind, { __html: string }>;

export function AssetDefs() {
  return (
    <svg width="0" height="0" aria-hidden="true" style={{ position: 'absolute' }}>
      <style>{SHAPE_CSS}</style>
      <defs>
        <filter id="soft" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="6" />
        </filter>
        <pattern id="iso" width="60" height="30" patternUnits="userSpaceOnUse">
          <path d="M0 0 L60 30 M60 0 L0 30" stroke="var(--grid)" strokeWidth="1" />
        </pattern>
        {KIND_IDS.map((k) => (
          <g id={`a-${k}`} key={k} dangerouslySetInnerHTML={SHAPES[k]} />
        ))}
      </defs>
    </svg>
  );
}

export function KindSwatch({ kind }: { kind: Kind }) {
  return (
    <svg width="34" height="34" viewBox={SHAPE_VIEWBOX} aria-hidden="true">
      <use href={`#a-${kind}`} />
    </svg>
  );
}
