import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';

/**
 * One tooltip for the whole app. Any element with `data-tip` gets it on hover and keyboard focus.
 * `data-tip` text can hold several lines (\n); a first line ending in ':' or set with `data-tip-title` is bold.
 * `data-tip-keys="F"` adds key chips. `data-tip-rich="<name>"` renders a richer popover from `rich`.
 */
export function Tooltips({ rich }: { rich: Record<string, () => ReactNode> }) {
  const [target, setTarget] = useState<HTMLElement | null>(null);
  const [pos, setPos] = useState<{ x: number; y: number; below: boolean } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const showTimer = useRef(0);
  const hideTimer = useRef(0);
  const warm = useRef(0);

  useEffect(() => {
    const find = (n: EventTarget | null) => (n instanceof Element ? (n.closest('[data-tip], [data-tip-rich]') as HTMLElement | null) : null);
    // Names in lists only need a tooltip when the ellipsis hides part of them.
    const truncated = (el: HTMLElement) => {
      const t = (el.querySelector('.list-title, .area-name, .map-chip-name, span:not(.list-icon):not(.area-dot):not(.area-badge)') as HTMLElement | null) ?? el;
      return t.scrollWidth > t.clientWidth + 1 || el.scrollWidth > el.clientWidth + 1;
    };
    const show = (el: HTMLElement) => {
      if (el.dataset.tipTruncated !== undefined && !truncated(el)) {
        hide(0);
        return;
      }
      clearTimeout(hideTimer.current);
      clearTimeout(showTimer.current);
      // Moving from one tip to the next is instant; the first one waits a moment so passing the mouse over things stays quiet.
      const delay = performance.now() - warm.current < 600 ? 0 : 280;
      showTimer.current = window.setTimeout(() => setTarget(el), delay);
    };
    const hide = (soon = 140) => {
      clearTimeout(showTimer.current);
      clearTimeout(hideTimer.current);
      hideTimer.current = window.setTimeout(() => {
        setTarget((t) => {
          if (t) warm.current = performance.now();
          return null;
        });
      }, soon);
    };
    const over = (e: PointerEvent) => {
      if (box.current?.contains(e.target as Node)) {
        clearTimeout(hideTimer.current);
        return;
      }
      const el = find(e.target);
      // A tap is not a hover: on touch only the rich popovers (the info and keys icons) open.
      if (el && e.pointerType !== 'mouse' && !el.dataset.tipRich) return;
      if (el) show(el);
      else hide();
    };
    let touch = false;
    const focusIn = (e: FocusEvent) => {
      const el = find(e.target);
      if (el && touch && !el.dataset.tipRich) return;
      if (el) show(el);
    };
    const key = (e: KeyboardEvent) => {
      touch = false;
      if (e.key === 'Escape') hide(0);
    };
    const away = () => hide(0);
    const down = (e: PointerEvent) => {
      touch = e.pointerType !== 'mouse';
      if (!box.current?.contains(e.target as Node)) away();
    };
    document.addEventListener('pointerover', over);
    document.addEventListener('focusin', focusIn);
    document.addEventListener('focusout', away);
    document.addEventListener('keydown', key);
    document.addEventListener('pointerdown', down);
    window.addEventListener('scroll', away, true);
    return () => {
      document.removeEventListener('pointerover', over);
      document.removeEventListener('focusin', focusIn);
      document.removeEventListener('focusout', away);
      document.removeEventListener('keydown', key);
      document.removeEventListener('pointerdown', down);
      window.removeEventListener('scroll', away, true);
    };
  }, []);

  useLayoutEffect(() => {
    if (!target || !box.current) {
      setPos(null);
      return;
    }
    const r = target.getBoundingClientRect();
    const b = box.current.getBoundingClientRect();
    const below = r.top - b.height - 12 < 8;
    const x = Math.min(window.innerWidth - b.width / 2 - 8, Math.max(b.width / 2 + 8, r.left + r.width / 2));
    setPos({ x, y: below ? r.bottom + 10 : r.top - 10, below });
    target.setAttribute('aria-describedby', 'app-tooltip');
    return () => target.removeAttribute('aria-describedby');
  }, [target]);

  if (!target) return null;
  const richName = target.dataset.tipRich;
  const text = target.dataset.tip ?? '';
  const lines = text.split('\n');
  const title = target.dataset.tipTitle ?? (lines.length > 1 && lines[0].endsWith(':') ? lines.shift()!.slice(0, -1) : undefined);
  const keys = target.dataset.tipKeys?.split(' ').filter(Boolean);

  return (
    <div
      ref={box}
      id="app-tooltip"
      role="tooltip"
      className={`tip${richName ? ' rich' : ''}${pos?.below ? ' below' : ''}`}
      style={pos ? { left: pos.x, top: pos.y, opacity: 1 } : { left: -9999, top: -9999, opacity: 0 }}
    >
      {richName && rich[richName] ? (
        rich[richName]()
      ) : (
        <>
          {title && <strong>{title}</strong>}
          {lines.map((l, i) => (
            <span key={i} className="tip-line">
              {l}
            </span>
          ))}
          {keys && (
            <span className="tip-keys">
              {keys.map((k) => (
                <kbd key={k}>{k}</kbd>
              ))}
            </span>
          )}
        </>
      )}
    </div>
  );
}
