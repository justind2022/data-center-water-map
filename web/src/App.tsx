import { useEffect, useMemo, useState } from 'react';
import bbox from '@turf/bbox';
import booleanPointInPolygon from '@turf/boolean-point-in-polygon';
import { point } from '@turf/helpers';
import type { Dataset } from './data/types';
import { loadDataset } from './data/load';
import { useAppState, type AppState, type Drop } from './state/url';
import { allResults, dcShareByHuc8, dropResult, isShown, scenarioOf, sitingShares } from './model/analysis';
import MapView from './components/MapView';
import Controls from './components/Controls';
import Legend from './components/Legend';
import { DropPanel, EmptyPanel, SitePanel } from './components/Panels';
import Findings from './components/Findings';
import { SHOW_FINDINGS } from './config';
import Cases from './components/Cases';
import About from './components/About';

export default function App() {
  const [ds, setDs] = useState<Dataset | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [state, update] = useAppState();
  useEffect(() => { loadDataset().then(setDs).catch(e => setErr(String(e))); }, []);
  useEffect(() => { document.body.classList.toggle('present', state.present); }, [state.present]);
  useEffect(() => {
    if (!state.present) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') update({ present: false }); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [state.present, update]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') update({ dropMode: false, play: false }); };
    window.addEventListener('keydown', onKey); return () => window.removeEventListener('keydown', onKey);
  }, [update]);
  useEffect(() => {
    if (!state.play) return;
    const t = setInterval(() => update(s => ({ month: (s.month + 1) % 12 })), state.present ? 900 : 700);
    return () => clearInterval(t);
  }, [state.play, state.present, update]);

  if (err) return <div className="loading">Could not load data: {err}</div>;
  if (!ds) return <div className="loading">Loading watersheds and data centers…</div>;
  return <Loaded ds={ds} state={state} update={update} />;
}

function Loaded({ ds, state, update }: { ds: Dataset; state: AppState; update: (p: Partial<AppState> | ((s: AppState) => Partial<AppState>)) => void }) {
  const sc = scenarioOf(state);
  const results = useMemo(() => allResults(ds, sc), [ds, state.cooling]); // eslint-disable-line react-hooks/exhaustive-deps
  const shownSites = useMemo(() => ds.sites.filter(s => isShown(s, results.get(s.p.id)!, state)), [ds, results, state.label, state.verified]); // eslint-disable-line react-hooks/exhaustive-deps
  const shown = useMemo(() => new Set(shownSites.map(s => s.p.id)), [shownSites]);

  const wsIndex = useMemo(() => ds.watersheds.features.map(f => ({ f, b: bbox(f as GeoJSON.Feature) })), [ds]);
  const findHuc8 = (lat: number, lon: number): string | null => {
    const pt = point([lon, lat]);
    for (const { f, b } of wsIndex) {
      if (lon < b[0] || lon > b[2] || lat < b[1] || lat > b[3]) continue;
      if (booleanPointInPolygon(pt, f as GeoJSON.Feature<GeoJSON.Polygon | GeoJSON.MultiPolygon>)) return f.properties.huc8;
    }
    return null;
  };
  const dropResults = useMemo(() => new Map(state.drops.map(d => { const h = findHuc8(d.lat, d.lon); return [d.id, { ws: h, r: dropResult(ds, d, h ? ds.wsByHuc8.get(h) : undefined, false) }]; })), [ds, state.drops]); // eslint-disable-line react-hooks/exhaustive-deps
  const centroids = useMemo(() => new Map(wsIndex.map(({ f, b }) => [f.properties.huc8, [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2] as [number, number]])), [wsIndex]);
  // While placing a site, preview the share of flow a site with the drop card's settings would take in every watershed
  const preview = useMemo(() => (state.dropMode ? sitingShares(ds, state.dropMw, state.dropCool, false, centroids) : null), [ds, state.dropMode, state.dropMw, state.dropCool, centroids]);
  const impact = useMemo(() => (state.layer === 'impact' ? dcShareByHuc8(ds, shownSites, results) : null), [ds, state.layer, shownSites, results]);

  const addDrop = (lat: number, lon: number) => update(s => { const id = `d${s.drops.length}`; return { drops: [...s.drops, { id, lat, lon, mw: s.dropMw, cool: s.dropCool }], sel: id, site: null, panel: true, dropMode: false }; });
  const removeDrop = (id: string) => update(s => ({ drops: s.drops.filter(d => d.id !== id).map((d, i) => ({ ...d, id: `d${i}` })), sel: null }));
  const changeDrop = (id: string, p: Partial<Drop>) => update(s => ({ drops: s.drops.map(d => (d.id === id ? { ...d, ...p } : d)) }));
  const [focus, setFocus] = useState<{ lat: number; lon: number; k: number } | null>(null);
  const openSite = (id: string) => { const s = ds.siteById.get(id); if (s) { update({ view: 'map', site: id, sel: null, panel: true }); setFocus({ lat: s.lat, lon: s.lon, k: Date.now() }); } };

  const selDrop = state.sel ? state.drops.find(d => d.id === state.sel) : null;
  const selSite = !selDrop && state.site ? ds.siteById.get(state.site) : null;
  const SHORT: Record<string, string> = { default: 'best estimate', evidenced: 'best estimate, all modeled', dry: 'what if all dry-cooled', avg: 'what if all at US average', evap: 'what if all evaporative' };
  const scenarioLabel = SHORT[state.cooling];

  return (
    <div className="app">
      <nav className="nav">
        <span className="brand">Data Center Water Map</span>
        {(['map', 'findings', 'cases', 'about'] as const).filter(v => v !== 'findings' || SHOW_FINDINGS).map(v => <a key={v} className={`tab${state.view === v ? ' on' : ''}`} onClick={() => update({ view: v })}>{v === 'map' ? 'Map' : v === 'findings' ? 'Findings' : v === 'cases' ? 'Case studies' : 'Project info'}</a>)}
        <span className="spacer" />
        <span className="small muted credit">EEPS 830 · Brown University · Justin Dang and Joohyun Cha</span>
        <button className="small" onClick={() => navigator.clipboard.writeText(window.location.href)}>Copy link</button>
        <button className="small" onClick={() => update({ present: true })}>Presentation mode</button>
      </nav>
      {state.present && <button className="exit-present" onClick={() => update({ present: false })} title="Exit presentation mode (Esc)">Exit presentation <span className="muted">Esc</span></button>}
      <div className={`main${state.view === 'map' ? ' map-view' : ''}`}>
        {state.view === 'map' && (
          <>
            <Controls ds={ds} state={state} update={update} />
            <div className="map-col">
              <div className="map-wrap"><MapView ds={ds} state={state} results={results} shown={shown} impact={impact} preview={preview} dropResults={dropResults} focus={focus}
                onSelectSite={id => update({ site: id, sel: null, panel: true })} onDrop={addDrop} onMoveDrop={(id, lat, lon) => changeDrop(id, { lat, lon })} onSelectDrop={id => update({ sel: id, site: null, panel: true })} /></div>
              <Legend state={state} />
              {(selDrop || selSite || !state.present) && (
                <button className="panel-handle" onClick={() => update({ panel: !state.panel })} title={state.panel ? 'Hide the side panel' : 'Show the side panel'} aria-label={state.panel ? 'Hide the side panel' : 'Show the side panel'}>{state.panel ? '›' : '‹'}</button>
              )}
            </div>
            {(selDrop || selSite || !state.present) && state.panel && (
              <aside className={`panel${selDrop || selSite ? '' : ' empty'}`}>
                {selDrop ? (
                  <DropPanel drop={selDrop} r={dropResults.get(selDrop.id)!.r} ws={dropResults.get(selDrop.id)!.ws ? ds.wsByHuc8.get(dropResults.get(selDrop.id)!.ws!) : undefined} ds={ds} state={state}
                    drops={state.drops.map(d => ({ d, r: dropResults.get(d.id)!.r, ws: dropResults.get(d.id)!.ws ? ds.wsByHuc8.get(dropResults.get(d.id)!.ws!) : undefined }))}
                    onChange={p => changeDrop(selDrop.id, p)} onRemove={() => removeDrop(selDrop.id)} onClose={() => update({ sel: null })} onSelect={id => update({ sel: id })} />
                ) : selSite ? (
                  <SitePanel site={selSite} r={results.get(selSite.p.id)!} ds={ds} state={state} onClose={() => update({ site: null })} onZoom={() => setFocus({ lat: selSite.lat, lon: selSite.lon, k: Date.now() })} />
                ) : <EmptyPanel ds={ds} sites={shownSites} results={results} label={scenarioLabel} />}
              </aside>
            )}
          </>
        )}
        {SHOW_FINDINGS && state.view === 'findings' && <Findings ds={ds} fig={state.fig} />}
        {state.view === 'cases' && <Cases ds={ds} onOpen={openSite} />}
        {state.view === 'about' && <About ds={ds} />}
      </div>
    </div>
  );
}
