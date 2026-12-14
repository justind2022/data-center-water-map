import { createContext, useContext, type MouseEvent, type ReactNode } from 'react';
import { CLEAR_SOURCES, NO_FILTERS, writeMethods, type MethodsState } from '../state/methods';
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
/** A citation: the words go to the source's entry further down the page, the arrow goes to the source itself. */
export function Cite({ id, url, title, children }: { id: string; url?: string; title?: string; children: ReactNode }) {
  const s = SOURCE_BY_ID.get(id); if (!s) throw new Error(`No source with id ${id}`);
  return <span className="cite"><Go to={{ ...CLEAR_SOURCES, hash: `source-${id}` }} title={title ?? s.citation}>{children}</Go>{'\u00a0'}<a href={url ?? s.url} target="_blank" rel="noreferrer" aria-label={`Open ${s.short}`} title="Open the source">↗</a></span>;
}

/** One row above each list: search, filters, how many are shown. */
export function FilterBar({ label, query, onQuery, count, active, onClear, children, end }: { label: string; query: string; onQuery: (v: string) => void; count: string; active: boolean; onClear: () => void; children?: ReactNode; end?: ReactNode }) {
  return (
    <div className="filter-bar" role="search" aria-label={label}>
      <input type="search" value={query} placeholder={label} aria-label={label} onChange={e => onQuery(e.target.value)} />
      {children}
      <span className="filter-count" aria-live="polite">{count}</span>
      {active && <button type="button" className="link" onClick={onClear}>Clear</button>}
      {end && <span className="filter-end">{end}</span>}
    </div>
  );
}
export function Chip({ name, value, options, onChange }: { name: string; value: string; options: readonly (string | readonly [string, string])[]; onChange: (v: string) => void }) {
  return (
    <select className={`chip${value ? ' on' : ''}`} value={value} aria-label={name} onChange={e => onChange(e.target.value)}>
      <option value="">{name}</option>
      {options.map(o => { const [v, text] = typeof o === 'string' ? [o, o] : o; return <option key={v} value={v}>{text}</option>; })}
    </select>
  );
}
/** A filter set by a link elsewhere on the page (one site or one source), removable here. */
export const Pinned = ({ children, onRemove }: { children: string; onRemove: () => void }) => <button type="button" className="chip on pinned" title={`Remove filter: ${children}`} onClick={onRemove}><span>{children}</span> ×</button>;
