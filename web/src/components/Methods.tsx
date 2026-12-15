import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { Dataset } from '../data/types';
import type { AppState } from '../state/url';
import { METHODS_SUMMARY } from '../content/text';
import { ALL_SOURCES, type Show } from '../model/methodsFilter';
import type { MethodsState } from '../state/methods';
import { PageContext } from './methodsPage';
import Claims from './Claims';
import { SHOW_LIMITATIONS } from '../config';
import { Bibliography, Calculation, Limitations, Sources } from './MethodsNotes';

/** How everything on the map was calculated and where it came from. Filters and the section scrolled to live in the URL (state/methods.ts). */
export default function Methods({ ds, m, jump, update, onShow }: { ds: Dataset; m: MethodsState; jump: number; update: (p: Partial<AppState> | ((s: AppState) => Partial<AppState>)) => void; onShow: (t: Show) => void }) {
  const page = useRef<HTMLDivElement>(null);
  const ctx = useMemo(() => ({
    m, set: (p: Partial<MethodsState>) => update(s => ({ m: { ...s.m, ...p } })),
    go: (p: Partial<MethodsState>) => update(s => ({ m: { ...s.m, ...p }, jump: s.jump + 1 })),
  }), [m, update]);

  const sites = useMemo(() => ds.sites.filter(s => s.p.mw_current > 0).map(s => [s.p.id, s.p.name] as [string, string]).sort((a, b) => a[1].localeCompare(b[1])), [ds]);
  // Sources starts collapsed; a link to it, to one source, or with a source filter opens it, before the page scrolls there
  const toSources = /^source(s$|-)/.test(m.hash);
  const [sourcesOpen, setSourcesOpen] = useState(toSources || !!m.rQ || !!m.rGroup); const [seen, setSeen] = useState(jump);
  if (seen !== jump) { setSeen(jump); if (toSources) setSourcesOpen(true); }

  useLayoutEffect(() => {
    if (!m.hash) { page.current!.scrollTop = 0; return; }
    document.getElementById(m.hash)?.scrollIntoView({ block: 'start' });
  }, [jump]); // eslint-disable-line react-hooks/exhaustive-deps -- only when a link asks for it, not while filtering


  return (
    <PageContext.Provider value={ctx}>
      <div className="page methods" ref={page}><div className="inner">
        <h1>Methods and sources</h1>

        <section id="summary"><h2>Our approach</h2>
          <div className="methods-summary">
            <div className="summary-text">{METHODS_SUMMARY.paragraphs.map(t => <p key={t}>{t}</p>)}</div>
            <div className="summary-lists">
              {METHODS_SUMMARY.lists.map(l => <div key={l.title}><h3>{l.title}</h3><ul>{l.items.map(t => <li key={t}>{t}</li>)}</ul></div>)}
            </div>
          </div>
        </section>
        <section id="calculation"><h2>Formulas</h2><Calculation ds={ds} /></section>
        <section id="claims"><h2>Where each number comes from</h2>
          <p className="small muted"><span className="tag src">sourced</span> comes straight from the source. <span className="tag calc">calculated from sourced inputs</span> is our own calculation, using the sources listed. Display choices, like colors and button sizes, are ours and aren’t listed, and neither are plain labels or common knowledge.</p>
          <Claims sites={sites} onShow={onShow} />
        </section>
        <section id="sources">
          <details className="section" open={sourcesOpen} onToggle={e => setSourcesOpen(e.currentTarget.open)}>
            <summary><h2>Sources ({ALL_SOURCES.length})</h2></summary>
            <Sources />
          </details>
        </section>
        <section id="bibliography">
          <details className="section" open={m.hash === 'bibliography'} key={m.hash === 'bibliography' ? jump : 'closed'}>
            <summary><h2>Annotated bibliography (15% sample)</h2></summary>
            <Bibliography />
          </details>
        </section>
        {SHOW_LIMITATIONS && <section id="limitations"><Limitations ds={ds} open={m.hash === 'limitations'} key={m.hash === 'limitations' ? jump : 'closed'} /></section>}
      </div></div>
    </PageContext.Provider>
  );
}
