export type Pt = { x: number; y: number };

export const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

/** Replaces each corner of a polyline with a short quadratic curve, sampled to points. */
export function roundCorners(pts: Pt[], r = 16): Pt[] {
  if (pts.length < 3) return pts;
  const out: Pt[] = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) {
    const [a, c, b] = [pts[i - 1], pts[i], pts[i + 1]];
    const la = Math.hypot(c.x - a.x, c.y - a.y);
    const lb = Math.hypot(b.x - c.x, b.y - c.y);
    const k = Math.min(r, la / 2, lb / 2);
    const p0 = { x: c.x - ((c.x - a.x) / la) * k, y: c.y - ((c.y - a.y) / la) * k };
    const p2 = { x: c.x + ((b.x - c.x) / lb) * k, y: c.y + ((b.y - c.y) / lb) * k };
    for (let s = 0; s <= 6; s++) {
      const t = s / 6;
      out.push({
        x: (1 - t) ** 2 * p0.x + 2 * (1 - t) * t * c.x + t * t * p2.x,
        y: (1 - t) ** 2 * p0.y + 2 * (1 - t) * t * c.y + t * t * p2.y,
      });
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}

export type Track = { pts: Pt[]; cum: number[]; length: number };

export function track(pts: Pt[]): Track {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
  return { pts, cum, length: cum[cum.length - 1] };
}

/** Point at fraction t (0..1) of the track's length. */
export function pointAt(tr: Track, t: number): Pt {
  const d = Math.max(0, Math.min(1, t)) * tr.length;
  let i = 1;
  while (i < tr.cum.length - 1 && tr.cum[i] < d) i++;
  const seg = tr.cum[i] - tr.cum[i - 1] || 1;
  const f = (d - tr.cum[i - 1]) / seg;
  const a = tr.pts[i - 1];
  const b = tr.pts[i];
  return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
}

export const toPath = (pts: Pt[]) => pts.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');

/** Frame-rate independent approach toward a target; stiffness is per second. */
export const approach = (cur: number, target: number, dt: number, stiffness = 7) => cur + (target - cur) * (1 - Math.exp(-dt * stiffness));
