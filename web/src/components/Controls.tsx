import { SHOW_FINDINGS } from '../config';
import type { Dataset } from '../data/types';
import type { AppState } from '../state/url';
import { COOLING_HINTS, COOLING_LABELS, MONTHS, type Cooling } from '../model/water';
import { DROP_RATE } from '../model/analysis';
import { fmtNum } from '../util/format';

/** Map scenarios: one best estimate, then the three what-ifs. ("Best estimate, modeled for every site" is on Findings only.) */
const MAP_COOLING: Cooling[] = ['default', 'dry', 'avg', 'evap'];

export default function Controls({ ds, state, update }: { ds: Dataset; state: AppState; update: (p: Partial<AppState>) => void }) {
  return (
    <div className="controls">
      <div className="card">
        <h3>Month · {MONTHS[state.month]}</h3>
        <div className="row">
          <button className={`small${state.play ? ' on' : ''}`} onClick={() => update({ play: !state.play })}>{state.play ? 'Pause' : 'Play'}</button>
          <input className="grow" type="range" min={1} max={12} value={state.month + 1} onChange={e => update({ month: +e.target.value - 1, play: false })} />
        </div>
        <div className="row tight" style={{ marginTop: 6 }}>
          <span className="small muted">Color by</span>
          <button className={`small${state.layer === 'sui' ? ' on' : ''}`} onClick={() => update({ layer: 'sui' })}>Water stress</button>
          <button className={`small${state.layer === 'impact' ? ' on' : ''}`} onClick={() => update({ layer: 'impact' })} title="Share of each watershed's typical flow that the data centers in it use, this month">Share of flow</button>
          <button className={`small${state.layer === 'grid' ? ' on' : ''}`} onClick={() => update({ layer: 'grid' })} title="Power plant water (grid factor): water used at power plants per kWh, by regional grid. Does not change by month or scenario">Power plant water</button>
        </div>
      </div>
      <div className="card">
        <h3>Cooling scenario</h3>
        <select value={state.cooling} onChange={e => update({ cooling: e.target.value as Cooling })} style={{ width: '100%' }} aria-label="Cooling scenario">
          {MAP_COOLING.map(k => <option key={k} value={k}>{COOLING_LABELS[k]}</option>)}
        </select>
        <div className="hint" style={{ marginTop: 4 }}>{COOLING_HINTS[state.cooling]}</div>
      </div>
      <div className="card">
        <h3>Drop a data center</h3>
        <div className="row">
          <button className={state.dropMode ? 'on' : 'primary'} onClick={() => update({ dropMode: !state.dropMode })}>{state.dropMode ? 'Click the map to place · done' : 'Place on map'}</button>
          {state.drops.length > 0 && <button className="small" onClick={() => update({ drops: [], sel: null })}>Clear {state.drops.length}</button>}
        </div>
        <div className="row" style={{ marginTop: 6 }}><span className="grow small" style={{ whiteSpace: 'nowrap' }}>IT power <b>{fmtNum(state.dropMw)} MW</b></span>{ds.constants.size_presets_mw.map(v => <button key={v} className={`small${state.dropMw === v ? ' on' : ''}`} onClick={() => update({ dropMw: v })}>{v}</button>)}</div>
        <input type="range" min={10} max={2000} step={10} value={state.dropMw} onChange={e => update({ dropMw: +e.target.value })} />
        <div className="row tight">{(['dry', 'avg', 'evap'] as const).map(c => <button key={c} className={`small${state.dropCool === c ? ' on' : ''}`} onClick={() => update({ dropCool: c })}>{c === 'evap' ? 'Evaporative' : c === 'dry' ? 'Dry' : 'US avg'} · {DROP_RATE(ds, c)}</button>)}<span className="small muted">L/kWh</span></div>
      </div>
      <div className="card filters">
        <h3>Filters</h3>
        <select value={state.label} onChange={e => update({ label: e.target.value as AppState['label'] })} style={{ width: '100%' }}><option value="all">All cooling types</option><option>Evaporative</option><option>Dry</option><option>Hybrid</option></select>
        <label className="row small" style={{ marginTop: 8, flexWrap: 'nowrap' }}>
          <input type="checkbox" checked={state.verified} onChange={e => update({ verified: e.target.checked })} />
          <span>Only operator-verified sites</span>
        </label>
        <div className="hint" style={{ marginTop: 4 }}>Map shows the {ds.sites.filter(s => s.p.mw_current > 0).length} operating sites.{SHOW_FINDINGS && ' Planned growth is on the Findings page.'}</div>
      </div>
    </div>
  );
}
