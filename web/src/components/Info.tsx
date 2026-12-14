import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

const WIDTH = 300;

/** ⓘ button: hover previews the note, click (or tap / Enter) keeps it open until the next click elsewhere or Esc. */
export function Info({ about, children }: { about: string; children: ReactNode }) {
  const btn = useRef<HTMLButtonElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [pos, setPos] = useState<{ left: number; top?: number; bottom?: number } | null>(null);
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
        onMouseEnter={() => { place(); setHover(true); }} onMouseLeave={() => setHover(false)}
        onClick={() => { place(); setHover(false); setPinned(!pinned); }}>i</button>
      {open && pos && createPortal(<div ref={pop} className="info-pop" role="note" style={{ ...pos, width: WIDTH }}>{children}</div>, document.body)}
    </>
  );
}

/** The method line at the bottom of a note: real terms, formula and source. */
export const How = ({ label = 'How it’s calculated', children }: { label?: string; children: ReactNode }) => <div className="how"><b>{label}</b>{children}</div>;

/** Collapsed section. Contents render only while open, so charts always measure a visible box. */
export function Fold({ title, value, children }: { title: string; value?: ReactNode; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <section className={`fold${open ? ' open' : ''}`}>
      <button type="button" className="fold-head" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className="fold-arrow" aria-hidden="true">›</span><span className="grow">{title}</span>{value != null && <span className="fold-value">{value}</span>}
      </button>
      {open && <div className="fold-body">{children}</div>}
    </section>
  );
}
