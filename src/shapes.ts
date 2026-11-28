// The isometric block library as SVG strings: no React, so graph.ts can load it in node.
// Origin is the block's ground center. P(u, v, z) maps to the screen in the same 2:1 dimetric as the canvas.
import type { Kind } from './types.ts';

type Pt = [number, number];
export type KindInfo = { color: string; label: string; group: string };

export const KIND_GROUPS = ['People and apps', 'Compute', 'Flow', 'Messages and notifications', 'Data', 'Money and identity', 'Outside services and infra'] as const;
const [PEOPLE, COMPUTE, FLOW, MESSAGES, DATA, MONEY, OUTSIDE] = KIND_GROUPS;
const K = (color: string, label: string, group: string): KindInfo => ({ color, label, group });

export const KINDS: Record<Kind, KindInfo> = {
  person: K('#DCE0E7', 'Person', PEOPLE),
  client: K('#F6C9DF', 'Client app or AI agent', PEOPLE),
  app: K('#DCE0E7', 'Web app', PEOPLE),
  browser: K('#D6E4FF', 'Web page', PEOPLE),
  mobile: K('#D6E4FF', 'Mobile app', PEOPLE),
  terminal: K('#2A2F3D', 'CLI or terminal', PEOPLE),
  server: K('#B9E2AF', 'Server', COMPUTE),
  worker: K('#9FD9C4', 'Worker', COMPUTE),
  fn: K('#FFD6A5', 'Function', COMPUTE),
  gateway: K('#B7D3F2', 'Gateway or load balancer', COMPUTE),
  orchestrator: K('#8FD0D9', 'Workflow engine', FLOW),
  workflow: K('#A9DEEA', 'Workflow', FLOW),
  activity: K('#C3E8F1', 'Step', FLOW),
  transform: K('#D2EEF5', 'Transform', FLOW),
  scheduler: K('#F5D0C5', 'Schedule', FLOW),
  queue: K('#F3CF9E', 'Message queue', MESSAGES),
  stream: K('#F6C177', 'Event stream', MESSAGES),
  email: K('#FBE3B8', 'Email', MESSAGES),
  sms: K('#C7E8C0', 'Text message', MESSAGES),
  push: K('#FBD383', 'Push notification', MESSAGES),
  sqldb: K('#A9C4F5', 'SQL database', DATA),
  table: K('#C9BDF5', 'Table', DATA),
  keytable: K('#FBD383', 'Key table', DATA),
  docstore: K('#F0BCD5', 'Document store', DATA),
  cache: K('#F7B2A6', 'Cache', DATA),
  bucket: K('#CDE6B8', 'File bucket', DATA),
  search: K('#CFE3D3', 'Search index', DATA),
  warehouse: K('#D9C6F7', 'Data warehouse', DATA),
  analytics: K('#A9C4F5', 'Analytics', DATA),
  payments: K('#DCE0E7', 'Payments', MONEY),
  invoice: K('#E9E1CF', 'Invoice or billing', MONEY),
  auth: K('#E8DF9C', 'Sign-in', MONEY),
  identity: K('#A9C4F5', 'Identity provider', MONEY),
  vault: K('#C3CBD8', 'Secrets vault', MONEY),
  external: K('#E2D5C3', 'Outside service', OUTSIDE),
  cloud: K('#F8C4AB', 'Cloud', OUTSIDE),
  ai: K('#D9C6F7', 'AI service', OUTSIDE),
  cdn: K('#A9DEEA', 'CDN', OUTSIDE),
  dns: K('#F8C4AB', 'DNS', OUTSIDE),
  monitor: K('#BFE6C8', 'Logs and monitoring', OUTSIDE),
  flags: K('#9FD9C4', 'Feature flags', OUTSIDE),
  maps: K('#CDE6B8', 'Maps and location', OUTSIDE),
  parcel: K('#E3BF8F', 'Shipping', OUTSIDE),
  calendar: K('#F7B2A6', 'Calendar', OUTSIDE),
};
export const KIND_IDS = Object.keys(KINDS) as Kind[];

const P = (u: number, v: number, z = 0): Pt => [+(u - v).toFixed(2), +((u + v) / 2 - z).toFixed(2)];
const pts = (a: Pt[]) => a.map((p) => p.join(',')).join(' ');

export function mix(hex: string, to: number, amount: number): string {
  const n = parseInt(hex.slice(1), 16);
  const ch = (s: number) => Math.round(((n >> s) & 255) * (1 - amount) + to * amount);
  return `#${((ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).padStart(6, '0')}`;
}
const lerp = (a: string, b: string, t: number) => {
  const x = parseInt(a.slice(1), 16), y = parseInt(b.slice(1), 16);
  const ch = (s: number) => Math.round(((x >> s) & 255) * (1 - t) + ((y >> s) & 255) * t);
  return `#${((ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).padStart(6, '0')}`;
};
const shades = (c: string) => ({ top: mix(c, 255, 0.45), left: mix(c, 0, 0.1), right: c, deep: mix(c, 0, 0.28) });

const poly = (p: Pt[], fill: string, cls = 's') => `<polygon class="${cls}" points="${pts(p)}" fill="${fill}"></polygon>`;
const path = (d: string, fill: string, cls = 's') => `<path class="${cls}" d="${d}" fill="${fill}"></path>`;
const line = (a: Pt, b: Pt, cls = 's') => `<path class="${cls}" d="M${a.join(' ')} L${b.join(' ')}" fill="none"></path>`;

type Fills = { topFill?: string; leftFill?: string; rightFill?: string };
function box({ u0, u1, v0, v1, z0 = 0, z1, c, topFill, leftFill, rightFill }: { u0: number; u1: number; v0: number; v1: number; z0?: number; z1: number; c: string } & Fills) {
  const s = shades(c);
  return [
    poly([P(u0, v1, z1), P(u1, v1, z1), P(u1, v1, z0), P(u0, v1, z0)], leftFill ?? s.left),
    poly([P(u1, v0, z1), P(u1, v1, z1), P(u1, v1, z0), P(u1, v0, z0)], rightFill ?? s.right),
    poly([P(u0, v0, z1), P(u1, v0, z1), P(u1, v1, z1), P(u0, v1, z1)], topFill ?? s.top),
  ].join('');
}
const cube = (a: number, b: number, h: number, c: string, z0 = 0, o: Fills = {}) => box({ u0: -a, u1: a, v0: -b, v1: b, z0, z1: z0 + h, c, ...o });

function cylinder({ R, h, z0 = 0, c, rings = 0, topFill }: { R: number; h: number; z0?: number; c: string; rings?: number; topFill?: string }) {
  const s = shades(c);
  const ry = R / 2, y0 = -z0, y1 = -z0 - h;
  let out = path(`M${-R} ${y1} L${-R} ${y0} A${R} ${ry} 0 0 0 ${R} ${y0} L${R} ${y1} Z`, s.left);
  out += `<path d="M0 ${y0 + ry} A${R} ${ry} 0 0 0 ${R} ${y0} L${R} ${y1} L0 ${y1} Z" fill="${s.right}"></path>`;
  out += path(`M${-R} ${y1} L${-R} ${y0} A${R} ${ry} 0 0 0 ${R} ${y0} L${R} ${y1}`, 'none');
  for (let i = 1; i <= rings; i++) {
    const y = y1 + (i * h) / (rings + 1);
    out += path(`M${-R} ${y} A${R} ${ry} 0 0 0 ${R} ${y}`, 'none', 's thin');
  }
  out += `<ellipse class="s" cx="0" cy="${y1}" rx="${R}" ry="${ry}" fill="${topFill ?? s.top}"></ellipse>`;
  return out;
}
const db = (R: number, h: number, c: string, tiers = 0) => cylinder({ R, h, c, rings: tiers });
const DB_R = 30;

// 24x24 glyphs painted onto faces.
const G = {
  gear: '<circle class="g" cx="12" cy="12" r="3.4" fill="#fff"></circle><path class="g" d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1" fill="none"></path><circle class="g" cx="12" cy="12" r="6.6" fill="none"></circle>',
  play: '<path class="g" d="M8 5.5v13l10.5-6.5z" fill="#fff"></path>',
  mail: '<rect class="g" x="3" y="6" width="18" height="12.5" rx="1.6" fill="#fff"></rect><path class="g" d="M3.5 7l8.5 6 8.5-6" fill="none"></path>',
  chat: '<path class="g" d="M4 4.5h16v11H10l-5 4v-4H4z" fill="#fff"></path><path class="g" d="M8 9h8M8 12h5" fill="none"></path>',
  lambda: '<path class="g" d="M6 4.5h3.2l8.8 15M12.4 11.3L6.5 19.5" fill="none"></path>',
  split: '<path class="g" d="M3 12h6M9 12l6-6h5M9 12h11M9 12l6 6h5" fill="none"></path><path class="g" d="M18 4l2 2-2 2M18 10l2 2-2 2M18 16l2 2-2 2" fill="none"></path>',
  clock: '<circle class="g" cx="12" cy="12" r="8.5" fill="#fff"></circle><path class="g" d="M12 7.5V12l3 2" fill="none"></path>',
  chevrons: '<path class="g" d="M5 7l5 5-5 5M12 7l5 5-5 5" fill="none"></path>',
  sparkle: '<path class="g" d="M12 2.5l2 6.5 6.5 2-6.5 2-2 6.5-2-6.5-6.5-2 6.5-2z" fill="#fff"></path>',
  funnel: '<path class="g" d="M4 5h16l-6 7v6l-4 2v-8z" fill="#fff"></path>',
  cloud: '<path class="g" d="M7 18h10a4 4 0 0 0 0-8 6 6 0 0 0-11.4 1.6A3.3 3.3 0 0 0 7 18z" fill="#fff"></path>',
  globe: '<circle class="g" cx="12" cy="12" r="8.5" fill="#fff"></circle><path class="g" d="M3.5 12h17M12 3.5c3.3 2.8 3.3 14.2 0 17M12 3.5c-3.3 2.8-3.3 14.2 0 17" fill="none"></path>',
  grid: '<rect class="g" x="4" y="5" width="16" height="14" rx="1.5" fill="#fff"></rect><path class="g" d="M4 9.5h16M4 14h16M10 9.5V19" fill="none"></path>',
  shield: '<path class="g" d="M12 2.5l8 3v6c0 5-3.5 8.8-8 10.5-4.5-1.7-8-5.5-8-10.5v-6z" fill="#fff"></path><path class="g" d="M8.5 12l2.5 2.5 4.5-5" fill="none"></path>',
};
const onTop = (u: number, v: number, z: number, g: string, s = 1) => { const [x, y] = P(u, v, z); return `<g transform="matrix(1 .5 -1 .5 ${x} ${y}) scale(${s}) translate(-12 -12)">${g}</g>`; };
const onRight = (u: number, v: number, z: number, g: string, s = 1) => { const [x, y] = P(u, v, z); return `<g transform="matrix(1 -.5 0 1 ${x} ${y}) scale(${s}) translate(-12 -12)">${g}</g>`; };
const onLeft = (u: number, v: number, z: number, g: string, s = 1) => { const [x, y] = P(u, v, z); return `<g transform="matrix(1 .5 0 1 ${x} ${y}) scale(${s}) translate(-12 -12)">${g}</g>`; };
// A glyph that stands up off the top face: an ink base, then the glyph a little higher.
const raised = (u: number, v: number, z: number, g: string, s = 1) => `<g class="lift">${onTop(u, v, z, g, s)}</g>${onTop(u, v, z + 2.5, g, s)}`;
const at = (u: number, v: number, svg: string) => { const [x, y] = P(u, v, 0); return `<g transform="translate(${x} ${y})">${svg}</g>`; };

// Extrude a profile drawn in the (u, z) plane back along v. The front face looks front-left, like the left face of a box.
function extrude(pts2: Pt[], v0: number, v1: number, c: string, o: { front?: string; top?: string; side?: string; smooth?: boolean } = {}) {
  const s = shades(c);
  const n = pts2.length;
  let area = 0;
  for (let i = 0; i < n; i++) { const a = pts2[i], b = pts2[(i + 1) % n]; area += a[0] * b[1] - b[0] * a[1]; }
  const ccw = area > 0;
  const sides: { key: number; p: Pt[]; fill: string }[] = [];
  for (let i = 0; i < n; i++) {
    const a = pts2[i], b = pts2[(i + 1) % n];
    const dx = b[0] - a[0], dz = b[1] - a[1];
    const nx = ccw ? dz : -dz, nz = ccw ? -dx : dx;
    if (nx <= 0.001 && nz <= 0.001) continue;
    const fill = nz > nx ? (o.top ?? s.top) : (o.side ?? s.right);
    sides.push({ key: (a[0] + b[0]) / 2 + (a[1] + b[1]) / 2, p: [P(a[0], v0, a[1]), P(b[0], v0, b[1]), P(b[0], v1, b[1]), P(a[0], v1, a[1])], fill });
  }
  sides.sort((x, y) => x.key - y.key);
  const front = poly(pts2.map((p) => P(p[0], v1, p[1])), o.front ?? s.left);
  if (!o.smooth) return sides.map((f) => poly(f.p, f.fill)).join('') + front;
  return sides.map((f) => poly(f.p, f.fill, 's halo')).join('') + sides.map((f) => poly(f.p, f.fill, 'nostroke')).join('') + front;
}
// Vertical prism from a polygon in the (u, v) floor plane.
function prism(uv: Pt[], z0: number, z1: number, c: string, o: { left?: string; right?: string; top?: string; sharp?: boolean } = {}) {
  const s = shades(c);
  const n = uv.length;
  let area = 0;
  for (let i = 0; i < n; i++) { const a = uv[i], b = uv[(i + 1) % n]; area += a[0] * b[1] - b[0] * a[1]; }
  const ccw = area > 0;
  const sides: { key: number; p: Pt[]; fill: string }[] = [];
  for (let i = 0; i < n; i++) {
    const a = uv[i], b = uv[(i + 1) % n];
    const du = b[0] - a[0], dv = b[1] - a[1];
    const nu = ccw ? dv : -dv, nv = ccw ? -du : du;
    if (nu + nv <= 0.001) continue;
    const t = Math.max(0, Math.min(1, nu / (Math.abs(nu) + Math.abs(nv) || 1)));
    sides.push({ key: (a[0] + b[0] + a[1] + b[1]) / 2, p: [P(a[0], a[1], z0), P(b[0], b[1], z0), P(b[0], b[1], z1), P(a[0], a[1], z1)], fill: lerp(o.left ?? s.left, o.right ?? s.right, t) });
  }
  sides.sort((x, y) => x.key - y.key);
  const top = poly(uv.map(([u, v]) => P(u, v, z1)), o.top ?? s.top);
  if (o.sharp) return sides.map((f) => poly(f.p, f.fill)).join('') + top;
  return sides.map((f) => poly(f.p, f.fill, 's halo')).join('') + sides.map((f) => poly(f.p, f.fill, 'nostroke')).join('') + top;
}
const arc = (cx: number, cz: number, r: number, a0: number, a1: number, k = 20): Pt[] =>
  Array.from({ length: k + 1 }, (_, i) => { const t = a0 + ((a1 - a0) * i) / k; return [+(cx + r * Math.cos(t)).toFixed(2), +(cz + r * Math.sin(t)).toFixed(2)]; });
const rrect = (x0: number, z0: number, x1: number, z1: number, r: number): Pt[] => [...arc(x1 - r, z0 + r, r, -Math.PI / 2, 0, 6), ...arc(x1 - r, z1 - r, r, 0, Math.PI / 2, 6), ...arc(x0 + r, z1 - r, r, Math.PI / 2, Math.PI, 6), ...arc(x0 + r, z0 + r, r, Math.PI, 1.5 * Math.PI, 6)];
const stadium = (u0: number, u1: number, v0: number, v1: number): Pt[] => { const r = (v1 - v0) / 2, vc = (v0 + v1) / 2; return [...arc(u1 - r, vc, r, -Math.PI / 2, Math.PI / 2, 10), ...arc(u0 + r, vc, r, Math.PI / 2, 1.5 * Math.PI, 10)]; };
const disc = (u: number, v: number, r: number, k = 24) => arc(u, v, r, 0, 2 * Math.PI, k).slice(0, k);
function gearPts(cu: number, cz: number, rIn: number, rOut: number, teeth: number): Pt[] {
  const out: Pt[] = [], step = (2 * Math.PI) / teeth;
  for (let k = 0; k < teeth; k++) {
    const a = k * step;
    for (const [r, d] of [[rIn, -0.27], [rOut, -0.14], [rOut, 0.14], [rIn, 0.27]]) out.push([+(cu + r * Math.cos(a + d * step)).toFixed(2), +(cz + r * Math.sin(a + d * step)).toFixed(2)]);
  }
  return out;
}
// Keep the part of a (u, z) polygon at or above z0.
function clipAbove(pts2: Pt[], z0: number): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i < pts2.length; i++) {
    const a = pts2[i], b = pts2[(i + 1) % pts2.length];
    const ia = a[1] >= z0, ib = b[1] >= z0;
    if (ia) out.push(a);
    if (ia !== ib) { const t = (z0 - a[1]) / (b[1] - a[1]); out.push([+(a[0] + t * (b[0] - a[0])).toFixed(2), z0]); }
  }
  return out;
}

// Painting on the front-left face of something whose front sits at depth v. Points are (u, z).
const leftPath = (v: number, d: Pt[]) => `<path class="s thin" d="${d.map(([u, z], i) => `${i ? 'L' : 'M'}${P(u, v, z).join(' ')}`).join(' ')}" fill="none"></path>`;
const leftPoly = (v: number, p: Pt[], fill: string, cls = 's thin') => poly(p.map(([u, z]) => P(u, v, z)), fill, cls);
const leftDot = (v: number, u: number, z: number, r: number, fill: string) => { const [x, y] = P(u, v, z); return `<ellipse class="s thin" cx="${x}" cy="${y}" rx="${r}" ry="${r}" fill="${fill}"></ellipse>`; };
const leftCircle = (v: number, u: number, z: number, r: number, fill: string, cls = 's thin') => { const [x, y] = P(u, v, z); return `<g transform="matrix(1 .5 0 1 ${x} ${y})"><circle class="${cls}" cx="0" cy="0" r="${r}" fill="${fill}"></circle></g>`; };
const onLeftRaw = (v: number, u: number, z: number, svg: string) => { const [x, y] = P(u, v, z); return `<g transform="matrix(1 .5 0 1 ${x} ${y})">${svg}</g>`; };

const LIGHTS: [number, string][] = [[0, '#F0642A'], [1, '#F3CF9E'], [2, '#B9E2AF']];

const DRAW: Record<Kind, (c: string) => string> = {
  // people and apps
  person(c) {
    const s = shades(c);
    return `<ellipse class="s" cx="0" cy="0" rx="24" ry="12" fill="${s.top}"></ellipse>` +
      path('M-17 -6 C-17 -38 17 -38 17 -6 A17 8.5 0 0 1 -17 -6 Z', s.right) +
      `<path d="M-17 -6 C-17 -22 -8.5 -30 0 -30 L0 2.5 A17 8.5 0 0 1 -17 -6 Z" fill="${s.left}"></path>` +
      path('M-17 -6 C-17 -38 17 -38 17 -6 A17 8.5 0 0 1 -17 -6 Z', 'none') +
      `<circle class="s" cx="0" cy="-49" r="11.5" fill="${s.top}"></circle>`;
  },
  client(c) { return cube(20, 20, 26, c) + raised(0, 0, 26, G.chat, 1.35); },
  app(c) {
    const s = shades(c);
    let o = box({ u0: -27, u1: 27, v0: -18, v1: 18, z1: 3, c });
    o += poly([P(-21, -14, 3), P(21, -14, 3), P(21, 2, 3), P(-21, 2, 3)], mix(c, 0, 0.18), 's thin');
    for (const v of [-10, -6, -2]) o += line(P(-21, v, 3), P(21, v, 3), 's hair');
    for (let u = -15; u <= 15; u += 6) o += line(P(u, -14, 3), P(u, 2, 3), 's hair');
    o += poly([P(-7, 6, 3), P(7, 6, 3), P(7, 14, 3), P(-7, 14, 3)], mix(c, 255, 0.25), 's thin');
    const L = (u: number, t: number, dv = 0) => P(u, -18 - 5 * t + dv, 3 + 40 * t);
    o += poly([L(-27, 1), L(27, 1), L(27, 1, -2), L(-27, 1, -2)], s.top);
    o += poly([L(27, 0), L(27, 1), L(27, 1, -2), L(27, 0, -2)], s.right);
    o += poly([L(-27, 0), L(27, 0), L(27, 1), L(-27, 1)], '#2A2F3D');
    const q = (u0: number, t0: number, u1: number, t1: number, f: string, cls = 's thin') => poly([L(u0, t0), L(u1, t0), L(u1, t1), L(u0, t1)], f, cls);
    o += q(-24, 0.06, 24, 0.94, '#FFFFFF');
    o += q(-24, 0.82, 24, 0.94, '#E7EDFF');
    for (const [i, col] of LIGHTS) { const [x, y] = L(-21 + i * 3.6, 0.88); o += `<circle class="s hair" cx="${x}" cy="${y}" r="1.2" fill="${col}"></circle>`; }
    o += q(-20, 0.46, 2, 0.74, '#A9C4F5') + q(6, 0.62, 20, 0.74, '#E3E6EC', 's hair') + q(6, 0.46, 20, 0.56, '#E3E6EC', 's hair');
    o += q(-20, 0.3, 20, 0.34, '#C9CED8', 'nostroke') + q(-20, 0.2, 8, 0.24, '#C9CED8', 'nostroke');
    o += q(-20, 0.1, -8, 0.15, '#F0642A', 'nostroke');
    return o;
  },
  browser(c) {
    const s = shades(c);
    let o = box({ u0: -30, u1: 30, v0: -2.5, v1: 2.5, z0: 0, z1: 54, c, topFill: s.top });
    o += leftPoly(2.5, [[-30, 54], [30, 54], [30, 45], [-30, 45]], s.deep);
    for (const [i, col] of LIGHTS) o += leftDot(2.5, -25 + i * 5, 49.5, 1.8, col);
    o += leftPoly(2.5, [[-25, 39], [5, 39], [5, 22], [-25, 22]], '#FFFFFF');
    o += leftPoly(2.5, [[9, 39], [25, 39], [25, 22], [9, 22]], s.top);
    o += leftPath(2.5, [[-25, 15], [25, 15]]) + leftPath(2.5, [[-25, 9], [10, 9]]);
    return o;
  },
  mobile(c) {
    let o = extrude(rrect(-14, 2, 14, 58, 5), -2.2, 2.2, '#2A2F3D', { front: '#3A4050', smooth: true });
    o += leftPoly(2.2, rrect(-12, 4.5, 12, 55.5, 3.5), mix(c, 255, 0.55));
    o += leftPoly(2.2, rrect(-4.5, 50.5, 4.5, 53.5, 1.5), '#2A2F3D', 'nostroke');
    const cols = ['#F0642A', '#B9E2AF', '#F3CF9E', '#C9BDF5', '#A9C4F5', '#F6C9DF', '#9FD9C4', '#FBD383', '#F7B2A6'];
    for (let r = 0; r < 3; r++) for (let k = 0; k < 3; k++) { const u = -9 + k * 7, z = 45 - r * 8; o += leftPoly(2.2, rrect(u - 2.6, z - 2.6, u + 2.6, z + 2.6, 1), cols[r * 3 + k], 's hair'); }
    o += leftPoly(2.2, rrect(-10.5, 9, 10.5, 17, 2.5), mix(c, 255, 0.8), 's hair');
    for (const u of [-6, 0, 6]) o += leftPoly(2.2, rrect(u - 2.4, 10.6, u + 2.4, 15.4, 1), '#FFFFFF', 's hair');
    o += leftPath(2.2, [[-4, 6.5], [4, 6.5]]);
    return o;
  },
  terminal() {
    let o = box({ u0: -30, u1: 30, v0: -2.5, v1: 2.5, z0: 0, z1: 52, c: '#2A2F3D', topFill: '#3A4050' });
    o += leftPoly(2.5, [[-30, 52], [30, 52], [30, 44], [-30, 44]], '#3A4050');
    for (const [i, col] of LIGHTS) o += leftDot(2.5, -25 + i * 5, 48, 1.6, col);
    o += `<g class="term">${leftPath(2.5, [[-24, 36], [-18, 32], [-24, 28]])}${leftPath(2.5, [[-14, 28], [-4, 28]])}</g>`;
    o += `<g class="dim">${leftPath(2.5, [[-24, 18], [14, 18]])}${leftPath(2.5, [[-24, 11], [4, 11]])}</g>`;
    return o;
  },

  // compute
  server(c) {
    let o = cube(18, 18, 80, c);
    for (let k = 0; k < 4; k++) {
      const z = 70 - k * 17;
      o += poly([P(18, 14, z), P(18, -14, z), P(18, -14, z - 11), P(18, 14, z - 11)], mix(c, 255, 0.25), 's thin');
      const [x, y] = P(18, -10, z - 5.5);
      o += `<circle class="s thin" cx="${x}" cy="${y}" r="1.9" fill="${k === 1 ? '#F0642A' : '#2F9E58'}"></circle>`;
      o += line(P(18, 10, z - 5.5), P(18, -4, z - 5.5), 's thin');
    }
    return o;
  },
  worker(c) { return cube(20, 20, 46, c) + raised(0, 0, 46, G.gear, 1.35) + onRight(20, 0, 23, G.chevrons, 0.9); },
  fn(c) {
    let o = cube(17, 17, 36, c);
    o += onLeft(0, 17, 18, G.lambda, 1.15);
    o += onRight(17, 0, 18, '<path class="g" d="M5 8l4 4-4 4M12 16h7" fill="none"></path>', 0.95);
    return o;
  },
  gateway(c) { return cube(26, 22, 18, c) + onTop(0, 0, 18, G.split, 1.5); },

  // flow: one step, a chain of steps, the engine that runs them
  orchestrator(c) {
    const s = shades(c);
    let o = box({ u0: -26, u1: 26, v0: -18, v1: 18, z1: 30, c });
    o += poly([P(-18, -3, 30), P(14, -3, 30), P(14, 3, 30), P(-18, 3, 30)], '#2A2F3D', 's thin');
    const gear = clipAbove(gearPts(-2, 43, 10, 14, 9), 30);
    o += extrude(gear, -3, 3, s.deep, { front: mix(c, 255, 0.35), top: mix(c, 255, 0.2), side: s.deep });
    o += leftCircle(3, -2, 43, 4, s.deep);
    const n = (u: number, z: number, f: string) => leftPoly(18, [[u - 3.5, z + 3.5], [u + 3.5, z + 3.5], [u + 3.5, z - 3.5], [u - 3.5, z - 3.5]], f);
    o += leftPath(18, [[-14, 15], [-6, 15], [-6, 22], [2, 22]]) + leftPath(18, [[-6, 15], [-6, 8], [2, 8]]) + leftPath(18, [[2, 22], [10, 22], [10, 15], [14, 15]]) + leftPath(18, [[2, 8], [10, 8], [10, 15]]);
    o += n(-15, 15, '#FFFFFF') + n(2, 22, '#FFFFFF') + n(2, 8, '#FFFFFF') + n(15, 15, '#F0642A');
    return o;
  },
  workflow(c) {
    let o = box({ u0: -32, u1: 32, v0: -13, v1: 13, z1: 6, c: mix(c, 255, 0.35) });
    for (const u of [-17, 7]) o += box({ u0: u, u1: u + 10, v0: -2, v1: 2, z0: 6, z1: 10, c: '#3D4453' });
    for (const [u, col] of [[-24, c], [0, c], [24, '#F0642A']] as [number, string][]) o += box({ u0: u - 7, u1: u + 7, v0: -7, v1: 7, z0: 6, z1: 22, c: col });
    o += raised(24, 0, 22, G.play, 0.62);
    return o;
  },
  activity(c) { return cube(15, 15, 30, c) + raised(0, 0, 30, G.play, 1.05); },
  transform(c) { return cube(20, 20, 50, c) + raised(0, 0, 50, G.funnel, 1.3); },
  scheduler(c) {
    const s = shades(c);
    let o = box({ u0: -22, u1: 22, v0: -8, v1: 8, z1: 44, c });
    o += onLeft(0, 8, 24, G.clock, 1.45);
    const [x, y] = P(0, 0, 44);
    o += `<path class="s" d="M${x - 9} ${y + 1} a9 6 0 0 1 18 0" fill="${s.top}"></path>`;
    return o;
  },

  // messages and notifications
  queue(c) {
    let o = box({ u0: -28, u1: 28, v0: -17, v1: 17, z1: 8, c });
    [-18, -6, 6, 18].forEach((u, i) => {
      o += box({ u0: u - 2.5, u1: u + 2.5, v0: -13, v1: 13, z0: 8, z1: 34, c: '#FFF8EC', rightFill: i === 3 ? '#FFFFFF' : '#FFF3DE', leftFill: '#F1E3C8', topFill: '#FFFDF8' });
    });
    o += onRight(20.5, 0, 21, G.mail, 0.95);
    return o;
  },
  stream(c) {
    let o = box({ u0: -36, u1: 36, v0: -11, v1: 11, z1: 10, c });
    [-26, -12, 2, 16].forEach((u, i) => { o += box({ u0: u - 5, u1: u + 5, v0: -6, v1: 6, z0: 10, z1: 18, c: i === 3 ? '#F0642A' : '#FFF3DE' }); });
    o += onTop(28, 0, 10, G.chevrons, 0.8);
    return o;
  },
  email(c) {
    let o = extrude(rrect(-17, 22, 17, 56, 2), -0.5, 0.5, '#FFFFFF', { front: '#FFFFFF' });
    o += leftPath(0.5, [[-11, 48], [9, 48]]) + leftPath(0.5, [[-11, 42], [4, 42]]);
    o += extrude([[-26, 6], [26, 6], [26, 40], [-26, 40]], -4, 4, c);
    o += leftPath(4, [[-26, 40], [0, 21], [26, 40]]);
    o += leftPath(4, [[-26, 6], [-7, 22]]) + leftPath(4, [[26, 6], [7, 22]]);
    o += leftDot(4, 0, 21, 4.5, '#F0642A');
    return o;
  },
  sms(c) {
    const out: Pt[] = [...rrect(-24, 22, 24, 58, 9), [-12, 22], [-18, 11], [-3, 22]];
    let o = extrude(out, -3, 3, c, { smooth: true });
    for (const u of [-10, 0, 10]) o += leftDot(3, u, 40, 3.2, '#FFFFFF');
    return o;
  },
  push(c) {
    const sh = shades(c);
    const body = 'M-24 -20 C-18 -24 -16 -30 -16 -42 C-16 -54 -9 -60 0 -60 C9 -60 16 -54 16 -42 C16 -30 18 -24 24 -20 Z';
    let o = `<circle class="s" cx="0" cy="-12" r="5" fill="${sh.deep}"></circle>`;
    o += `<circle class="s" cx="0" cy="-63" r="4" fill="${sh.deep}"></circle>`;
    o += path(body, sh.right);
    o += `<path d="M-24 -20 C-18 -24 -16 -30 -16 -42 C-16 -54 -9 -60 0 -60 L0 -20 Z" fill="${sh.left}"></path>`;
    o += `<path d="M-9 -50 C-11 -44 -11 -36 -12 -30" fill="none" style="stroke:#fff;stroke-width:2.4;stroke-linecap:round;opacity:.7"></path>`;
    o += path(body, 'none');
    o += `<ellipse class="s" cx="0" cy="-20" rx="24" ry="6" fill="${sh.top}"></ellipse>`;
    o += `<circle class="s" cx="15" cy="-56" r="7" fill="#F0642A"></circle>`;
    return o;
  },

  // data: one cylinder family, told apart by height, tiers and the thing on top
  sqldb(c) { return db(DB_R + 2, 60, c, 2); },
  table(c) { return db(DB_R + 2, 26, c, 0) + raised(0, 0, 26, G.grid, 1.45); },
  keytable(c) {
    const h = 40;
    let o = db(DB_R, h, c, 1);
    o += `<ellipse class="s thin" cx="0" cy="${-h}" rx="5" ry="2.5" fill="#3D4453"></ellipse>`;
    const key: Pt[] = [[-2, h], [2, h], [2, h + 3], [6, h + 3], [6, h + 6], [2, h + 6], [2, h + 9], [5, h + 9], [5, h + 12], [2, h + 12], [2, h + 17], [-2, h + 17]];
    o += extrude(key, -1.2, 1.2, '#FFFFFF', { front: '#FFFFFF' });
    o += extrude(disc(0, h + 25, 8.5, 20), -1.2, 1.2, '#FFFFFF', { front: '#FFFFFF', smooth: true });
    o += leftCircle(1.2, 0, h + 26.5, 2.8, mix(c, 0, 0.25));
    return o;
  },
  docstore(c) {
    const h = 40;
    let o = db(DB_R, h, c, 1);
    const page = (du: number, z: number): Pt[] => [[-11 + du, z], [11 + du, z], [11 + du, z + 22], [5 + du, z + 28], [-11 + du, z + 28]];
    o += extrude(page(-5, h + 4), -4, -2, '#FFFFFF', { front: '#F2F3F6' });
    o += extrude(page(2, h), -1, 1, '#FFFFFF', { front: '#FFFFFF' });
    o += leftPoly(1, [[13, h + 22], [7, h + 22], [7, h + 28]], '#E3E6EC');
    for (const [z, e] of [[20, 4], [14, 9], [8, 6]]) o += leftPath(1, [[-5, h + z], [e, h + z]]);
    return o;
  },
  cache(c) {
    const h = 20;
    let o = db(DB_R + 4, h, c, 0);
    const bolt: Pt[] = [[2, h + 34], [-9, h + 14], [-1, h + 14], [-5, h], [10, h + 20], [2, h + 20], [9, h + 34]];
    o += extrude(bolt, -1.6, 1.6, '#FBD383', { front: '#FFE7A6' });
    return o;
  },
  bucket(c) {
    const s = shades(c);
    let o = path('M-34 -54 L-26 0 A26 13 0 0 0 26 0 L34 -54 Z', s.right) +
      `<path d="M-34 -54 L-26 0 A26 13 0 0 0 0 13 L0 -38 Z" fill="${s.left}"></path>` +
      path('M-34 -54 L-26 0 A26 13 0 0 0 26 0 L34 -54', 'none') +
      path('M-31 -32 A31 15.5 0 0 0 31 -32', 'none', 's thin');
    o += `<ellipse class="s" cx="0" cy="-54" rx="34" ry="17" fill="${s.top}"></ellipse><ellipse class="s thin" cx="0" cy="-54" rx="29" ry="14.5" fill="#3D4453"></ellipse>`;
    o += poly([[-16, -52], [-8, -76], [6, -72], [0, -50]], '#FFFFFF', 's thin');
    o += poly([[-2, -50], [10, -68], [20, -62], [12, -46]], '#F3CF9E', 's thin');
    o += `<path class="s" d="M-34 -54 A34 17 0 0 0 34 -54 L29 -54 A29 14.5 0 0 1 -29 -54 Z" fill="${s.top}"></path>`;
    return o;
  },
  search(c) {
    const h = 34;
    let o = db(DB_R, h, c, 1);
    o += extrude([[3, h], [9, h], [1, h + 14], [-4, h + 12]], -1.6, 1.6, '#3D4453', { front: '#3D4453' });
    o += extrude(disc(-6, h + 22, 11, 24), -1.6, 1.6, mix(c, 0, 0.2), { smooth: true, front: mix(c, 0, 0.1) });
    o += leftCircle(1.6, -6, h + 22, 7.5, '#FFFFFF');
    o += onLeftRaw(1.6, -6, h + 22, '<path d="M-4 -3 A5 5 0 0 1 1 -5.5" fill="none" style="stroke:#9AA1AE;stroke-width:1.6;stroke-linecap:round"></path>');
    return o;
  },
  warehouse(c) {
    let o = `<g transform="translate(0 -6)">${db(26, 58, c, 2)}</g>`;
    o += `<g transform="translate(-24 6)">${db(18, 32, mix(c, 255, 0.25), 1)}</g>`;
    o += `<g transform="translate(24 6)">${db(18, 32, mix(c, 255, 0.25), 1)}</g>`;
    return o;
  },
  analytics(c) {
    let o = box({ u0: -28, u1: 28, v0: -14, v1: 14, z1: 4, c: '#DCE0E7' });
    for (const [u, h, col] of [[-18, 16, mix(c, 255, 0.35)], [0, 32, c], [18, 50, '#F0642A']] as [number, number, string][]) o += box({ u0: u - 7, u1: u + 7, v0: -7, v1: 7, z0: 4, z1: 4 + h, c: col });
    return o;
  },

  // money and identity
  payments(c) {
    let o = box({ u0: -20, u1: 20, v0: -11, v1: 11, z1: 24, c });
    o += poly([P(-15, -2, 24), P(15, -2, 24), P(15, 1.5, 24), P(-15, 1.5, 24)], '#2A2F3D', 's thin');
    const card: Pt[] = [[-13, 24], [13, 24], ...arc(10.5, 46.5, 2.5, 0, Math.PI / 2, 4), ...arc(-10.5, 46.5, 2.5, Math.PI / 2, Math.PI, 4)];
    o += extrude(card, -1, 1, '#3D5AFE', { front: '#4F6BFF' });
    o += leftPoly(1, [[-9, 42], [-3, 42], [-3, 37], [-9, 37]], '#F3CF9E');
    o += leftPath(1, [[-9, 31], [9, 31]]);
    o += line(P(-15, 1.5, 24), P(15, 1.5, 24), 's thin');
    o += leftPoly(11, [[-16, 20], [-2, 20], [-2, 13], [-16, 13]], '#DFF5E3');
    for (const z of [18, 13, 8]) for (const u of [4, 10, 16]) o += leftDot(11, u, z, 1.6, z === 8 && u === 16 ? '#2F9E58' : '#FFFFFF');
    o += leftPath(11, [[-14, 7], [-4, 7]]);
    return o;
  },
  invoice(c) {
    const zig: Pt[] = [];
    for (let i = 0; i <= 8; i++) zig.push([16 - i * 4, i % 2 ? 0 : 4]);
    let o = extrude(([[-16, 54], [16, 54], ...zig] as Pt[]).reverse(), -1.5, 1.5, c, { front: '#FFFDF7' });
    o += leftPath(1.5, [[-10, 46], [10, 46]]) + leftPath(1.5, [[-10, 40], [4, 40]]) + leftPath(1.5, [[-10, 34], [7, 34]]);
    o += `<g class="ink">${leftPath(1.5, [[-10, 20], [10, 20]])}</g>`;
    o += leftPath(1.5, [[-10, 14], [-2, 14]]) + leftPath(1.5, [[4, 14], [10, 14]]);
    return o;
  },
  auth(c) { return cube(20, 20, 44, c) + onRight(20, 0, 22, G.shield, 1.15); },
  identity(c) {
    let o = extrude(rrect(-17, 2, 17, 48, 4), -1.5, 1.5, c, { front: mix(c, 255, 0.55) });
    o += leftPoly(1.5, [[-17, 41], [17, 41], ...arc(13, 44, 4, 0, Math.PI / 2, 5), ...arc(-13, 44, 4, Math.PI / 2, Math.PI, 5)], c);
    o += box({ u0: -4, u1: 4, v0: -1, v1: 1, z0: 46, z1: 54, c: '#C9CED8' });
    o += leftCircle(1.5, 0, 29, 6, '#FFFFFF');
    o += leftPath(1.5, [[-9, 15], [-9, 16], [-5, 20], [5, 20], [9, 16], [9, 15]]);
    o += leftPath(1.5, [[-10, 8], [10, 8]]);
    return o;
  },
  vault(c) {
    const s = shades(c);
    let o = '';
    for (const [u, v] of [[-18, 16], [18, 16], [18, -16]]) o += box({ u0: u - 3, u1: u + 3, v0: v - 3, v1: v + 3, z1: 4, c: '#3D4453' });
    o += box({ u0: -22, u1: 22, v0: -20, v1: 20, z0: 4, z1: 50, c });
    o += box({ u0: -18, u1: 18, v0: 20, v1: 22.5, z0: 8, z1: 46, c: mix(c, 255, 0.15) });
    for (const z of [14, 36]) o += box({ u0: -21, u1: -18, v0: 20, v1: 23.5, z0: z, z1: z + 6, c: '#3D4453' });
    const spokes = [0, 1, 2, 3].map((k) => { const a = (k * Math.PI) / 2 + Math.PI / 4; return [Math.cos(a) * 10, Math.sin(a) * 10]; });
    o += onLeftRaw(22.5, 4, 26, `<circle class="s" cx="0" cy="0" r="9" fill="${s.deep}"></circle><circle class="s thin" cx="0" cy="0" r="6.4" fill="${mix(c, 255, 0.15)}"></circle>${spokes.map(([x, y]) => `<path class="s" d="M0 0L${x.toFixed(1)} ${y.toFixed(1)}" fill="none" style="stroke-width:2.4"></path><circle class="s thin" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="2.2" fill="#F0642A"></circle>`).join('')}<circle class="s thin" cx="0" cy="0" r="2.6" fill="#3D4453"></circle>`);
    o += onLeftRaw(22.5, -9, 38, `<circle class="s thin" cx="0" cy="0" r="4.2" fill="#FFFFFF"></circle><path class="s thin" d="M0 -4.2V-1.5" fill="none"></path>`);
    return o;
  },

  // outside services and infra
  external(c) { return cube(22, 22, 18, c) + raised(0, 0, 18, G.globe, 1.35); },
  cloud(c) { return cube(22, 22, 18, c) + raised(0, 0, 18, G.cloud, 1.5); },
  ai(c) { return cube(20, 20, 50, c) + raised(0, 0, 50, G.sparkle, 1.4); },
  cdn(c) {
    const s = shades(c);
    let o = cylinder({ R: 42, h: 5, c: mix(c, 255, 0.3) });
    o += cylinder({ R: 6, h: 14, z0: 5, c: mix(c, 0, 0.15) });
    o += `<g transform="translate(0 -38)"><circle class="s" cx="0" cy="0" r="19" fill="${s.top}"></circle><path d="M0 -19 A19 19 0 0 1 0 19 A9 19 0 0 0 0 -19 Z" fill="${s.right}"></path><ellipse class="s thin" cx="0" cy="0" rx="8" ry="19" fill="none"></ellipse><path class="s thin" d="M-19 0 A19 6 0 0 0 19 0" fill="none"></path><circle class="s" cx="0" cy="0" r="19" fill="none"></circle></g>`;
    for (const [u, v] of [[-4, 26], [26, -4], [18, 18]]) o += box({ u0: u - 4.5, u1: u + 4.5, v0: v - 4.5, v1: v + 4.5, z0: 5, z1: 14, c: '#F0642A' });
    return o;
  },
  dns(c) {
    let o = cylinder({ R: 12, h: 4, c: '#C9CED8' });
    o += box({ u0: -2, u1: 2, v0: -2, v1: 2, z0: 4, z1: 66, c: '#B9A58C' });
    o += extrude([[-2, 46], [26, 46], [34, 52], [26, 58], [-2, 58]], 2, 5, c);
    o += extrude(([[2, 30], [-26, 30], [-34, 36], [-26, 42], [2, 42]] as Pt[]).reverse(), 2, 5, mix(c, 0, 0.1));
    return o;
  },
  monitor(c) {
    let o = box({ u0: -22, u1: 22, v0: -16, v1: 16, z1: 36, c });
    const rows: [string, number][] = [['#2F9E58', 14], ['#2F9E58', 6], ['#F3B33D', 10], ['#F0642A', 16], ['#2F9E58', 2]];
    rows.forEach(([col, end], i) => { const z = 30 - i * 6; o += leftDot(16, -16, z, 1.9, col) + leftPath(16, [[-11, z], [end, z]]); });
    const R = 15, cz = 36;
    o += extrude(arc(0, cz, R, 0, Math.PI, 18), -2, 2, '#FFFFFF', { front: '#FFFFFF' });
    const band = (a0: number, a1: number, col: string) => leftPoly(2, [...arc(0, cz, R - 2, a0, a1, 6), ...arc(0, cz, R - 6, a1, a0, 6)], col, 'nostroke');
    o += band(Math.PI * 0.67, Math.PI, '#2F9E58') + band(Math.PI * 0.33, Math.PI * 0.67, '#F3B33D') + band(0, Math.PI * 0.33, '#F0642A');
    o += leftPath(2, [[0, cz], [9 * Math.cos(1.2), cz + 9 * Math.sin(1.2)]]).replace('s thin', 's') + leftDot(2, 0, cz, 2, '#3D4453');
    return o;
  },
  flags(c) {
    let o = box({ u0: -30, u1: 30, v0: -22, v1: 22, z1: 7, c });
    const sw = (v0: number, on: boolean) => {
      const v1 = v0 + 15, vc = v0 + 7.5;
      return prism(stadium(-21, 21, v0, v1), 7, 10, on ? '#F0642A' : '#C9CED8', on ? {} : { top: '#B5BBC7' }) + at(on ? 13.5 : -13.5, vc, cylinder({ R: 8.4, h: 3.5, z0: 9, c: '#FFFFFF' }));
    };
    o += sw(-18, false) + sw(1, true);
    return o;
  },
  maps(c) {
    let o = '';
    for (const [u0, u1, col] of [[-27, -9, mix(c, 0, 0.08)], [-9, 9, mix(c, 255, 0.3)], [9, 27, mix(c, 0, 0.08)]] as [number, number, string][]) o += box({ u0, u1, v0: -18, v1: 18, z1: 3, c: col });
    o += `<path class="ember" d="M${P(-20, 12, 3).join(' ')} L${P(-6, -4, 3).join(' ')} L${P(4, 0, 3).join(' ')}" fill="none" style="stroke-dasharray:3 4"></path>`;
    o += `<ellipse cx="${P(4, 0, 3)[0]}" cy="${P(4, 0, 3)[1]}" rx="5" ry="2.5" fill="rgba(30,34,48,.25)"></ellipse>`;
    const pin: Pt[] = [...arc(4, 27, 11, -0.35, Math.PI + 0.35, 14), [4, 3]];
    o += extrude(pin, -3, 3, '#F0642A', { smooth: true });
    o += leftCircle(3, 4, 27, 4.2, '#FFFFFF');
    return o;
  },
  parcel(c) {
    let o = cube(22, 18, 36, c);
    o += poly([P(-2, -18, 36), P(2, -18, 36), P(2, 18, 36), P(-2, 18, 36)], '#EBD7B8', 's thin');
    o += leftPoly(18, [[-2, 36], [2, 36], [2, 0], [-2, 0]], '#EBD7B8');
    o += leftPoly(18, [[-17, 30], [-6, 30], [-6, 22], [-17, 22]], '#FFFFFF');
    o += leftPath(18, [[-15, 27], [-8, 27]]);
    return o;
  },
  calendar(c) {
    let o = extrude([[-22, 0], [22, 0], [22, 46], [-22, 46]], -3, 3, '#FFFFFF', { front: '#FFFFFF' });
    o += leftPoly(3, [[-22, 46], [22, 46], [22, 35], [-22, 35]], c);
    for (const u of [-11, 11]) o += box({ u0: u - 1.5, u1: u + 1.5, v0: -1, v1: 2, z0: 41, z1: 51, c: '#3D4453' });
    for (let r = 0; r < 3; r++) for (let k = 0; k < 4; k++) { const u = -17 + k * 9.5, z = 28 - r * 9; o += leftPoly(3, [[u, z], [u + 6, z], [u + 6, z - 5], [u, z - 5]], r === 1 && k === 2 ? '#F0642A' : mix(c, 255, 0.55), 's hair'); }
    return o;
  },
};

/** Inner SVG markup for one block, without a ground shadow (the canvas draws that). Wrap it in `.cm-shape` so SHAPE_CSS applies. */
export const shapeSvg = (kind: Kind, color?: string) => DRAW[kind](color ?? KINDS[kind].color);

/** A viewBox that fits every shape. */
export const SHAPE_VIEWBOX = '-56 -100 112 128';

const INK = 'var(--shape-ink, #1E2230)';
const RULES = [
  '.lift{opacity:.3}',
  `.lift .g{stroke:${INK};stroke-width:2.2}`,
  `.lift [fill]:not([fill="none"]){fill:${INK}}`,
  '.nostroke{stroke:none}',
  '.s.hair{stroke-width:.8}',
  '.term .s{stroke:#5FD48C;stroke-width:1.8}',
  '.dim .s{stroke:#8A93A6}',
  '.ink .s{stroke-width:1.8}',
  `.s{stroke:${INK};stroke-width:1.6;stroke-linejoin:round;stroke-linecap:round}`,
  '.s.thin{stroke-width:1.15}',
  '.s.halo{stroke-width:3.2}',
  `.g{stroke:${INK};stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}`,
  '.ember{stroke:#F0642A;stroke-width:2.2;stroke-linecap:round;stroke-linejoin:round}',
];
/** Every rule sits under `.cm-shape`, so the classes cannot reach the rest of the page. Order matters: later rules win ties. */
export const SHAPE_CSS = RULES.map((r) => `.cm-shape ${r}`).join('');
