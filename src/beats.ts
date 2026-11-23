import type { GraphNode, JourneyStep, NodeState, Tone } from './types.ts';

export type Settled = {
  state: Record<string, NodeState>;
  fill: Record<string, number>;
  badges: Record<string, { text: string; tone: Tone }>;
  move: Record<string, [number, number]>;
  crowd: Record<string, number>;
  visible: Set<string>;
  hud: { label: string; value: string; tone?: Tone }[];
};

/** Folds beats 0..upto into the scene state at that beat. Later beats win. */
export function settle(nodes: GraphNode[], steps: JourneyStep<unknown>[] | undefined, upto: number): Settled {
  const out: Settled = {
    state: {},
    fill: {},
    badges: {},
    move: {},
    crowd: {},
    visible: new Set(nodes.filter((n) => !n.hidden).map((n) => n.id)),
    hud: [],
  };
  for (const st of (steps ?? []).slice(0, upto + 1)) {
    Object.assign(out.state, st.state);
    Object.assign(out.fill, st.fill);
    Object.assign(out.badges, st.badges);
    Object.assign(out.move, st.move);
    Object.assign(out.crowd, st.crowd);
    st.show?.forEach((id) => out.visible.add(id));
    st.hide?.forEach((id) => out.visible.delete(id));
    for (const h of st.hud ?? []) {
      const i = out.hud.findIndex((x) => x.label === h.label);
      if (i >= 0) out.hud[i] = h;
      else out.hud.push(h);
    }
  }
  for (const [id, b] of Object.entries(out.badges)) if (!b.text) delete out.badges[id];
  for (const [id, s] of Object.entries(out.state)) if (s === 'ok') delete out.state[id];
  return out;
}
