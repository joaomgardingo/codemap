import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import './styles.css';
import type { Graph } from './types.ts';

const root = createRoot(document.getElementById('root')!);
fetch('graph.json')
  .then((r) => {
    if (!r.ok) throw new Error(`graph.json returned ${r.status}. Build it with npm run dev or npm run share.`);
    return r.json() as Promise<Graph>;
  })
  .then((g) => root.render(<App graph={g} />))
  .catch((e: Error) => root.render(<p style={{ padding: 24 }}>{e.message}</p>));
