import { createContext, useContext, type MouseEvent, type ReactNode } from 'react';
import { NO_FILTERS, writeMethods, type MethodsState } from '../state/methods';
import { SOURCE_BY_ID } from '../model/methodsFilter';

/** Shared by the sections of Methods and sources: current filters, a way to change them in place, and a way to change them and scroll. */
export const PageContext = createContext<{ m: MethodsState; set: (p: Partial<MethodsState>) => void; go: (p: Partial<MethodsState>) => void }>({ m: NO_FILTERS, set: () => {}, go: () => {} });

/** Link within the page: keeps the other sections' filters, applies these, scrolls to `to.hash`. */
export function Go({ to, className, title, children }: { to: Partial<MethodsState>; className?: string; title?: string; children: ReactNode }) {
  const { m, go } = useContext(PageContext);
  const q = new URLSearchParams({ view: 'methods' }); const hash = writeMethods(q, { ...m, ...to });
  const onClick = (e: MouseEvent) => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); go(to); };
  return <a className={className} title={title} href={`?${q}${hash}`} onClick={onClick}>{children}</a>;
}
/** A citation: opens the document itself. `id` ties it to its entry in Sources. */
export function Cite({ id, url, children }: { id: string; url?: string; children: ReactNode }) {
  const s = SOURCE_BY_ID.get(id); if (!s) throw new Error(`No source with id ${id}`);
  return <a className="cite" href={url ?? s.url} title={s.citation} target="_blank" rel="noreferrer">{children}{'\u00a0'}↗</a>;
}

/** One row above each list: search, filters, how many are shown. */
export function FilterBar({ label, query, onQuery, count, onClear, children }: { label: string; query: string; onQuery: (v: string) => void; count: string; onClear?: () => void; children?: ReactNode }) {
  return (
    <div className="filter-bar" role="search" aria-label={label}>
      <input type="search" value={query} placeholder={label} aria-label={label} onChange={e => onQuery(e.target.value)} />
      {children}
      <span className="filter-count" aria-live="polite">{count}</span>
      {onClear && <button type="button" className="link" onClick={onClear}>Clear</button>}
    </div>
  );
}
/** A dropdown filter. `all` is what it says when nothing is picked. */
export function Chip({ name, all, value, options, onChange }: { name: string; all: string; value: string; options: readonly (string | readonly [string, string])[]; onChange: (v: string) => void }) {
  return (
    <select className={`chip${value ? ' on' : ''}`} value={value} aria-label={name} onChange={e => onChange(e.target.value)}>
      <option value="">{all}</option>
      {options.map(o => { const [v, text] = typeof o === 'string' ? [o, o] : o; return <option key={v} value={v}>{text}</option>; })}
    </select>
  );
}
