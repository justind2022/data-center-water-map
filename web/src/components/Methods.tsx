import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { Dataset } from '../data/types';
import type { AppState } from '../state/url';
import { METHODS_SUMMARY, VERIFICATION_NOTE, VERIFICATION_SUMMARY } from '../content/text';
import { ALL_SOURCES, type Show } from '../model/methodsFilter';
import { SECTIONS, type MethodsState, type Section } from '../state/methods';
import { Go, PageContext } from './methodsPage';
import Claims from './Claims';
import { Calculation, Limitations, Sources } from './MethodsNotes';

/** How everything on the map was calculated and where it came from. Filters and the section scrolled to live in the URL (state/methods.ts). */
export default function Methods({ ds, m, jump, update, onShow }: { ds: Dataset; m: MethodsState; jump: number; update: (p: Partial<AppState> | ((s: AppState) => Partial<AppState>)) => void; onShow: (t: Show) => void }) {
  const page = useRef<HTMLDivElement>(null); const nav = useRef<HTMLElement>(null);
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

  // the section in view, for the nav
  const [here, setHere] = useState<Section>('summary');
  const asked = m.hash.startsWith('source-') ? 'sources' : m.hash;
  useEffect(() => {
    const el = page.current!;
    const onScroll = () => {
      const line = nav.current!.getBoundingClientRect().bottom + 40;
      const atEnd = el.scrollTop > 0 && el.scrollTop + el.clientHeight >= el.scrollHeight - 2;
      // a short page can't scroll its last sections to the top, so at the end show the one asked for
      const want = SECTIONS.find(s => s[0] === asked)?.[0]; const top = want ? document.getElementById(want)!.getBoundingClientRect().top : -1;
      setHere(atEnd ? (want && top >= 0 && top < window.innerHeight ? want : 'verification') : SECTIONS.map(s => s[0]).filter(id => document.getElementById(id)!.getBoundingClientRect().top <= line).pop() ?? 'summary');
    };
    onScroll(); el.addEventListener('scroll', onScroll, { passive: true }); return () => el.removeEventListener('scroll', onScroll);
  }, [jump, asked]);

  return (
    <PageContext.Provider value={ctx}>
      <div className="page methods" ref={page}><div className="inner">
        <h1>Methods and sources</h1>
        <nav className="methods-nav" ref={nav} aria-label="On this page">
          {SECTIONS.map(([id, name]) => <Go key={id} to={{ hash: id }} className={here === id ? 'on' : ''}>{name}</Go>)}
        </nav>

        <section id="summary"><h2>Summary</h2>
          {METHODS_SUMMARY ? <p>{METHODS_SUMMARY}</p> : <div className="todo">Team methods summary to be written (src/content/text.ts → METHODS_SUMMARY).</div>}
        </section>
        <section id="calculation"><h2>The calculation</h2><Calculation ds={ds} /></section>
        <section id="claims"><h2>Every number on the map</h2>
          <p className="small muted"><span className="tag src">sourced</span> comes straight from the source. <span className="tag calc">calculated from sourced inputs</span> is our own calculation, using the sources listed. Display choices, like colors and button sizes, are ours and aren’t listed, and neither are plain labels or common knowledge.</p>
          <Claims sites={sites} onShow={onShow} />
        </section>
        <section id="sources">
          <details className="section" open={sourcesOpen} onToggle={e => setSourcesOpen(e.currentTarget.open)}>
            <summary><h2>Sources · {ALL_SOURCES.length} references</h2>{VERIFICATION_SUMMARY ? <span className="muted small">{VERIFICATION_SUMMARY}</span> : <span className="todo inline">Team verification summary, one line, to be written (VERIFICATION_SUMMARY).</span>}</summary>
            <Sources />
          </details>
        </section>
        <section id="limitations"><Limitations ds={ds} open={m.hash === 'limitations'} key={m.hash === 'limitations' ? jump : 'closed'} /></section>
        <section id="verification"><h2>Verification</h2>
          {VERIFICATION_NOTE ? <p>{VERIFICATION_NOTE}</p> : <div className="todo">Team note on how the numbers were checked, to be written (src/content/text.ts → VERIFICATION_NOTE).</div>}
          <h3>Verification log</h3>
          <p className="small muted">To be added.</p>
        </section>
      </div></div>
    </PageContext.Provider>
  );
}
