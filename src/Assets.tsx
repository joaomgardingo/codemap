import type { ReactNode } from 'react';
import type { Kind } from './types.ts';

export const INK = '#1E2230';

export const KINDS: Record<Kind, { color: string; label: string }> = {
  person: { color: '#DCE0E7', label: 'Person' },
  client: { color: '#F6C9DF', label: 'Client app or AI agent' },
  app: { color: '#DCE0E7', label: 'Web app' },
  server: { color: '#B9E2AF', label: 'Server' },
  worker: { color: '#9FD9C4', label: 'Worker' },
  orchestrator: { color: '#8FD0D9', label: 'Workflow engine' },
  queue: { color: '#F3CF9E', label: 'Message queue' },
  workflow: { color: '#A9DEEA', label: 'Workflow' },
  activity: { color: '#C3E8F1', label: 'Step' },
  transform: { color: '#D2EEF5', label: 'Transform' },
  table: { color: '#C9BDF5', label: 'Table' },
  keytable: { color: '#FBD383', label: 'Key table' },
  docstore: { color: '#F0BCD5', label: 'Document store' },
  sqldb: { color: '#A9C4F5', label: 'SQL database' },
  cache: { color: '#F7B2A6', label: 'Cache' },
  bucket: { color: '#CDE6B8', label: 'File bucket' },
  cloud: { color: '#F8C4AB', label: 'Cloud' },
  auth: { color: '#E8DF9C', label: 'Sign-in' },
  ai: { color: '#D9C6F7', label: 'AI service' },
  external: { color: '#E2D5C3', label: 'Outside service' },
};

function mix(hex: string, to: number, amount: number): string {
  const n = parseInt(hex.slice(1), 16);
  const ch = (shift: number) => Math.round(((n >> shift) & 255) * (1 - amount) + to * amount);
  return `#${((ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).padStart(6, '0')}`;
}
const shades = (c: string) => ({ top: mix(c, 255, 0.4), left: mix(c, 0, 0.12), right: c });

const stroke = { stroke: INK, strokeWidth: 2, strokeLinejoin: 'round' as const };
const glyph = { fill: 'none', stroke: INK, strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };

function Box({ h, color, w = 40, d = 20, children }: { h: number; color: string; w?: number; d?: number; children?: ReactNode }) {
  const s = shades(color);
  return (
    <g {...stroke}>
      <path d={`M${-w} ${-h} L0 ${d - h} L0 ${d} L${-w} 0 Z`} fill={s.left} />
      <path d={`M0 ${d - h} L${w} ${-h} L${w} 0 L0 ${d} Z`} fill={s.right} />
      <path d={`M0 ${-d - h} L${w} ${-h} L0 ${d - h} L${-w} ${-h} Z`} fill={s.top} />
      {children}
    </g>
  );
}

function Cylinder({ h, color, r = 40, rings = 1 }: { h: number; color: string; r?: number; rings?: number }) {
  const s = shades(color);
  const ry = r / 2;
  return (
    <g {...stroke}>
      <path d={`M${-r} ${-h} L${-r} 0 A${r} ${ry} 0 0 0 ${r} 0 L${r} ${-h} Z`} fill={s.left} />
      <path d={`M0 ${ry} A${r} ${ry} 0 0 0 ${r} 0 L${r} ${-h} L0 ${-h} Z`} fill={s.right} stroke="none" />
      <path d={`M${-r} ${-h} L${-r} 0 A${r} ${ry} 0 0 0 ${r} 0 L${r} ${-h}`} fill="none" />
      {Array.from({ length: rings }, (_, i) => {
        const y = -h + ((i + 1) * h) / (rings + 1);
        return <path key={i} d={`M${-r} ${y} A${r} ${ry} 0 0 0 ${r} ${y}`} fill="none" strokeWidth={1.6} />;
      })}
      <ellipse cx={0} cy={-h} rx={r} ry={ry} fill={s.top} />
    </g>
  );
}

/** Paints a 24x24 glyph flat on the top face of a box of height h. */
const onTop = (h: number, g: ReactNode, size = 1) => (
  <g transform={`translate(0 ${-h}) matrix(1 .5 -1 .5 0 0) scale(${size}) translate(-12 -12)`}>{g}</g>
);
/** Paints a 24x24 glyph on the right face. */
const onRight = (h: number, g: ReactNode, size = 0.9) => (
  <g transform={`translate(20 ${10 - h / 2}) matrix(1 -.5 0 1 0 0) scale(${size}) translate(-12 -12)`}>{g}</g>
);

const G = {
  cycle: <path {...glyph} d="M19 12a7 7 0 1 1-2-4.9 M19 4v4h-4" />,
  funnel: <path {...glyph} d="M4 5h16l-6 7v6l-4 2v-8z" fill="#FFFFFF" />,
  gear: (
    <g {...glyph}>
      <circle cx={12} cy={12} r={3.2} fill="#FFFFFF" />
      <path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1" />
    </g>
  ),
  bolt: <path {...glyph} d="M13 2L5 14h6l-1 8 8-12h-6z" fill="#FFF4D6" />,
  shield: (
    <g {...glyph}>
      <path d="M12 2l8 3v6c0 5-3.5 9-8 11-4.5-2-8-6-8-11V5z" fill="#FFFFFF" />
      <circle cx={12} cy={10} r={2.4} />
      <path d="M12 12.4v4" />
    </g>
  ),
  sparkle: <path {...glyph} d="M12 2l2.2 6.6L21 11l-6.8 2.4L12 20l-2.2-6.6L3 11l6.8-2.4z" fill="#FFFFFF" />,
  globe: (
    <g {...glyph}>
      <circle cx={12} cy={12} r={9} fill="#FFFFFF" />
      <path d="M3 12h18M12 3c3.5 3 3.5 15 0 18M12 3c-3.5 3-3.5 15 0 18" />
    </g>
  ),
  chat: <path {...glyph} d="M4 4h16v11H10l-5 4v-4H4z" fill="#FFFFFF" />,
  cloud: <path {...glyph} d="M7 18h10a4 4 0 0 0 0-8 6 6 0 0 0-11.4 1.6A3.3 3.3 0 0 0 7 18z" fill="#FFFFFF" />,
  mail: (
    <g {...glyph}>
      <rect x={3} y={6} width={18} height={12} rx={1.5} fill="#FFFFFF" />
      <path d="M3 7l9 6 9-6" />
    </g>
  ),
  rack: <path {...glyph} d="M4 6h16M4 12h16M4 18h16M6 6h.01M6 12h.01M6 18h.01" strokeWidth={2.2} />,
};

function Person({ color }: { color: string }) {
  const s = shades(color);
  return (
    <g {...stroke}>
      <path d="M-24 -6 C-24 -40 24 -40 24 -6 A24 12 0 0 1 -24 -6 Z" fill={s.right} />
      <circle cx={0} cy={-56} r={15} fill={s.top} />
    </g>
  );
}

function Laptop({ color }: { color: string }) {
  const s = shades(color);
  return (
    <g {...stroke}>
      <path d="M-40 -10 L0 10 L0 20 L-40 0 Z" fill={s.left} />
      <path d="M0 10 L40 -10 L40 0 L0 20 Z" fill={s.right} />
      <path d="M0 -30 L40 -10 L0 10 L-40 -10 Z" fill={s.top} />
      <path d="M-40 -10 L0 -30 L0 -90 L-40 -70 Z" fill="#2A2F3D" />
      <path d="M-35 -16 L-5 -31 L-5 -83 L-35 -68 Z" fill="#E7EDFF" strokeWidth={1.4} />
      <path d="M-31 -32 L-25 -42 L-18 -39 L-10 -53" fill="none" stroke="#F0642A" strokeWidth={2.2} />
    </g>
  );
}

function Bucket({ color }: { color: string }) {
  const s = shades(color);
  return (
    <g {...stroke}>
      <path d="M-40 -56 L-30 0 A30 15 0 0 0 30 0 L40 -56 Z" fill={s.right} />
      <path d="M-40 -56 L-30 0 A30 15 0 0 0 0 15 L0 -36 Z" fill={s.left} stroke="none" />
      <path d="M-40 -56 L-30 0 A30 15 0 0 0 30 0 L40 -56" fill="none" />
      <path d="M-36 -34 A36 18 0 0 0 36 -34" fill="none" strokeWidth={1.6} />
      <ellipse cx={0} cy={-56} rx={40} ry={20} fill="#3D4453" />
      <path d="M-14 -58 l10 -18 l14 4 z" fill="#FFFFFF" strokeWidth={1.6} />
    </g>
  );
}

function Conveyor({ color }: { color: string }) {
  const s = shades(color);
  return (
    <g>
      <Box h={22} color={color} w={56} d={28} />
      <g {...stroke}>
        <path d="M-30 -35 L26 -7" fill="none" strokeWidth={1.4} strokeDasharray="4 5" />
        <path d="M-14 -51 L42 -23" fill="none" strokeWidth={1.4} strokeDasharray="4 5" />
      </g>
      {[-34, -10, 14].map((x, i) => (
        <g key={x} transform={`translate(${x} ${x / 2 - 28}) scale(.28)`}>
          <Box h={40} color={i === 1 ? '#F0642A' : s.top} />
        </g>
      ))}
    </g>
  );
}

const ASSETS: Record<Kind, (c: string) => ReactNode> = {
  person: (c) => <Person color={c} />,
  client: (c) => <Box h={26} color={c}>{onTop(26, G.chat, 1.1)}</Box>,
  app: (c) => <Laptop color={c} />,
  server: (c) => <Box h={78} color={c}>{onRight(78, G.rack, 1.1)}</Box>,
  worker: (c) => <Box h={50} color={c}>{onTop(50, G.gear, 1.15)}</Box>,
  orchestrator: (c) => <Conveyor color={c} />,
  queue: (c) => <Box h={24} color={c} w={48} d={24}>{onTop(24, G.mail, 1.3)}</Box>,
  workflow: (c) => <Box h={50} color={c}>{onTop(50, G.cycle, 1.15)}</Box>,
  activity: (c) => <Box h={36} color={c}>{onTop(36, G.cycle, 0.9)}</Box>,
  transform: (c) => <Box h={50} color={c}>{onTop(50, G.funnel, 1.1)}</Box>,
  table: (c) => <Cylinder h={55} color={c} />,
  keytable: (c) => <Cylinder h={64} color={c} r={44} />,
  docstore: (c) => (
    <g>
      {[0, -16, -32].map((y) => (
        <g key={y} transform={`translate(0 ${y})`}>
          <Box h={10} color={c} />
        </g>
      ))}
    </g>
  ),
  sqldb: (c) => <Cylinder h={62} color={c} rings={2} />,
  cache: (c) => <Box h={28} color={c}>{onTop(28, G.bolt, 1.15)}</Box>,
  bucket: (c) => <Bucket color={c} />,
  cloud: (c) => <Box h={18} color={c}>{onTop(18, G.cloud, 1.2)}</Box>,
  auth: (c) => <Box h={44} color={c}>{onRight(44, G.shield, 0.95)}</Box>,
  ai: (c) => <Box h={50} color={c}>{onTop(50, G.sparkle, 1.15)}</Box>,
  external: (c) => <Box h={18} color={c}>{onTop(18, G.globe, 1.1)}</Box>,
};

export function AssetDefs() {
  return (
    <svg width="0" height="0" aria-hidden="true" style={{ position: 'absolute' }}>
      <defs>
        <filter id="soft" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="6" />
        </filter>
        <pattern id="iso" width="60" height="30" patternUnits="userSpaceOnUse">
          <path d="M0 0 L60 30 M60 0 L0 30" stroke="var(--grid)" strokeWidth="1" />
        </pattern>
        {(Object.keys(ASSETS) as Kind[]).map((k) => (
          <g id={`a-${k}`} key={k}>
            {ASSETS[k](KINDS[k].color)}
          </g>
        ))}
      </defs>
    </svg>
  );
}

export function KindSwatch({ kind }: { kind: Kind }) {
  return (
    <svg width="34" height="34" viewBox="-50 -95 100 125" aria-hidden="true">
      <use href={`#a-${kind}`} />
    </svg>
  );
}
