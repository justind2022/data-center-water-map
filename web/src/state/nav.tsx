import { createContext, useContext, type MouseEvent, type ReactNode } from 'react';
import { NO_FILTERS, writeMethods, type MethodsState } from './methods';

/** Opens Methods and sources with these filters, scrolled to `hash`. Provided by App. */
export const NavContext = createContext<(m: Partial<MethodsState>) => void>(() => {});
/** The map element "Show on map" is pointing at right now, so a folded section knows to open. */
export const HighlightContext = createContext<string | null>(null);

/** A real link (opens in a new tab too) that normally moves within the app. */
export function MethodsLink({ to, className, children }: { to: Partial<MethodsState>; className?: string; children: ReactNode }) {
  const open = useContext(NavContext);
  const q = new URLSearchParams({ view: 'methods' }); const hash = writeMethods(q, { ...NO_FILTERS, ...to });
  const onClick = (e: MouseEvent) => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); open(to); };
  return <a className={className} href={`?${q}${hash}`} onClick={onClick}>{children}</a>;
}
/** Last line of the map's ⓘ notes: formulas, shared constants and their sources all live on Methods and sources. */
export const FormulaLink = () => <div className="formula">Formula and sources: <MethodsLink to={{ hash: 'calculation' }}>Methods</MethodsLink></div>;
/** On a site panel's Evidence and sources row: that site's claims, with their sources and calculations. */
export const SiteMethodsLink = ({ site }: { site: string }) => <span className="fold-action" title="This site’s sources and calculations on Methods and sources"><MethodsLink to={{ cSite: site, hash: 'claims' }}>Methods{'\u00a0'}→</MethodsLink></span>;
/** Last row of the overview panel: the overview's claims, with their sources and calculations. */
export const OverviewMethodsLink = () => <p className="panel-methods"><MethodsLink to={{ cSection: 'Overview panel', hash: 'claims' }}><span>Sources and calculation</span><span aria-hidden="true">→</span></MethodsLink></p>;
