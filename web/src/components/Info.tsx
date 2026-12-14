import { useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { HighlightContext } from '../state/nav';

const WIDTH = 300;

/** ⓘ button: hover previews the note, click (or tap / Enter) keeps it open until the next click elsewhere or Esc. */
export function Info({ about, children }: { about: string; children: ReactNode }) {
  const btn = useRef<HTMLButtonElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [pos, setPos] = useState<{ left: number; top?: number; bottom?: number } | null>(null);
  const leave = useRef(0); // a moment to move from the button onto the note, so its link can be clicked
  const stay = () => window.clearTimeout(leave.current);
  const goSoon = () => { stay(); leave.current = window.setTimeout(() => setHover(false), 200); };
  useEffect(() => () => window.clearTimeout(leave.current), []);
  const open = hover || pinned;
  const place = () => {
    const b = btn.current!.getBoundingClientRect();
    const left = Math.max(8, Math.min(b.left + b.width / 2 - WIDTH / 2, window.innerWidth - WIDTH - 8));
    setPos(b.bottom > window.innerHeight * 0.65 ? { left, bottom: window.innerHeight - b.top + 6 } : { left, top: b.bottom + 6 });
  };
  useEffect(() => {
    if (!open) return;
    const close = () => { setHover(false); setPinned(false); };
    const onDown = (e: PointerEvent) => { if (!btn.current?.contains(e.target as Node) && !pop.current?.contains(e.target as Node)) close(); };
    // capture + stop, so Esc closes the note first and only then stops Play or placing a site
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
    document.addEventListener('pointerdown', onDown, true);
    document.addEventListener('keydown', onKey, true);
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    return () => {
      document.removeEventListener('pointerdown', onDown, true);
      document.removeEventListener('keydown', onKey, true);
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('resize', close);
    };
  }, [open]);
  return (
    <>
      <button ref={btn} type="button" className={`info${open ? ' on' : ''}`} aria-label={`About: ${about}`} aria-expanded={open}
        onMouseEnter={() => { stay(); place(); setHover(true); }} onMouseLeave={goSoon}
        onClick={() => { place(); setHover(false); setPinned(!pinned); }}>i</button>
      {open && pos && createPortal(<div ref={pop} className="info-pop" role="note" onMouseEnter={stay} onMouseLeave={goSoon} style={{ ...pos, width: WIDTH }}>{children}</div>, document.body)}
    </>
  );
}

/** Collapsed section; opens by itself when "Show on map" points at it (`hl`). `action` is a link at the right end of its header, usable without opening it. Contents render only while open, so charts always measure a visible box. */
export function Fold({ title, value, hl, action, children }: { title: string; value?: ReactNode; hl?: string; action?: ReactNode; children: ReactNode }) {
  const target = useContext(HighlightContext); const isTarget = !!hl && target === hl;
  const [open, setOpen] = useState(isTarget); const [was, setWas] = useState(isTarget);
  if (isTarget !== was) { setWas(isTarget); if (isTarget) setOpen(true); }
  return (
    <section className={`fold${open ? ' open' : ''}`} data-hl={hl}>
      <div className="fold-row"><button type="button" className="fold-head" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className="fold-arrow" aria-hidden="true">›</span><span className="grow">{title}</span>{value != null && <span className="fold-value">{value}</span>}
      </button>{action}</div>
      {open && <div className="fold-body">{children}</div>}
    </section>
  );
}
