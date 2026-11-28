/** 24px stroke icons. One stroke width, round caps, colored by currentColor. */
const PATHS = {
  panelLeft: 'M4 5h16v14H4zM9.5 5v14',
  panelRight: 'M4 5h16v14H4zM14.5 5v14',
  menu: 'M4 6h16M4 12h16M4 18h16',
  search: 'M10.5 4.5a6 6 0 1 1 0 12 6 6 0 0 1 0-12zM15 15l5 5',
  info: 'M12 3.5a8.5 8.5 0 1 1 0 17 8.5 8.5 0 0 1 0-17zM12 11v5.5M12 7.6v.2',
  moon: 'M19.5 14.5A7.5 7.5 0 0 1 9.5 4.5a7.5 7.5 0 1 0 10 10z',
  sun: 'M12 8a4 4 0 1 1 0 8 4 4 0 0 1 0-8zM12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4',
  chevRight: 'M9.5 6l6 6-6 6',
  chevDown: 'M6 9.5l6 6 6-6',
  chevUp: 'M6 14.5l6-6 6 6',
  play: 'M8 5.5v13l10-6.5z',
  pause: 'M8.5 5.5v13M15.5 5.5v13',
  prev: 'M17 6v12l-9-6zM6.5 6v12',
  next: 'M7 6v12l9-6zM17.5 6v12',
  replay: 'M4.5 12a7.5 7.5 0 1 0 2.2-5.3M4.5 4.5v4h4',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  fit: 'M4.5 9V4.5H9M15 4.5h4.5V9M19.5 15v4.5H15M9 19.5H4.5V15',
  legend: 'M4 6.5h4M4 12h4M4 17.5h4M11 6.5h9M11 12h9M11 17.5h9',
  keyboard: 'M3 6.5h18v11H3zM6.5 10h.01M10 10h.01M13.5 10h.01M17 10h.01M7.5 14h9',
  route: 'M6 18.5a2 2 0 1 1 0-4 2 2 0 0 1 0 4zM18 9.5a2 2 0 1 1 0-4 2 2 0 0 1 0 4zM8 16.5h6.5a3 3 0 0 0 0-6h-5a3 3 0 0 1 0-6H16',
  alert: 'M12 4l9 15.5H3zM12 10v4.2M12 16.8v.2',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  shieldCheck: 'M12 3.5l7.5 3v5.5c0 4.5-3.2 7.8-7.5 9.5-4.3-1.7-7.5-5-7.5-9.5V6.5zM8.8 12.2l2.3 2.3 4.3-4.5',
  workflow: 'M5 4.5h5v5H5zM14 14.5h5v5h-5zM7.5 9.5v3.5a2 2 0 0 0 2 2H14',
  map: 'M3.5 6.5l5.5-2 6 2 5.5-2v13l-5.5 2-6-2-5.5 2zM9 4.5v13M15 6.5v13',
  code: 'M8.5 7l-5 5 5 5M15.5 7l5 5-5 5',
  external: 'M14 4.5h5.5V10M19.5 4.5L11 13M17.5 14v4.5a1 1 0 0 1-1 1h-11a1 1 0 0 1-1-1v-11a1 1 0 0 1 1-1H10',
  arrowRight: 'M5 12h14M13.5 6.5L19 12l-5.5 5.5',
  arrowLeft: 'M19 12H5M10.5 6.5L5 12l5.5 5.5',
  enter: 'M19.5 5v6.5a2 2 0 0 1-2 2H5M9 9.5L5 13.5l4 4',
  arrowUp: 'M12 19V5M6.5 10.5L12 5l5.5 5.5',
  arrowDown: 'M12 5v14M6.5 13.5L12 19l5.5-5.5',
  close: 'M6 6l12 12M18 6L6 18',
  layers: 'M12 4l8.5 4.5L12 13 3.5 8.5zM3.5 12.5L12 17l8.5-4.5M3.5 16.5L12 21l8.5-4.5',
  editor: 'M4 5.5h16v13H4zM7.5 10l2.5 2-2.5 2M12 14h4.5',
  diamond: 'M12 4.5l7.5 7.5-7.5 7.5L4.5 12z',
  diff: 'M12 4.5v7M8.5 8h7M8.5 16.5h7M4.5 4.5h15v15h-15z',
  enterInside: 'M10 4.5H5.5v15H10M14 8l4 4-4 4M18 12H9',
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 18, className }: { name: IconName; size?: number; className?: string }) {
  return (
    <svg className={`i${className ? ` ${className}` : ''}`} width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d={PATHS[name]} />
    </svg>
  );
}
