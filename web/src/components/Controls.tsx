import type { Dataset } from '../data/types';
import type { AppState } from '../state/url';
import { COOLING_LABELS, MONTHS, type Cooling, type PowerMode } from '../model/water';
import { DROP_RATE } from '../model/analysis';
import { fmtNum } from '../util/format';

export default function Controls({ ds, state, update }: { ds: Dataset; state: AppState; update: (p: Partial<AppState>) => void }) {
  const hasClimate = !!ds.climate;
  return (
    <div className="controls">
      <div className="card">
        <h3>Month · {MONTHS[state.month]}</h3>
        <div className="row">
          <button className={`small${state.play ? ' on' : ''}`} onClick={() => update({ play: !state.play })}>{state.play ? 'Pause' : 'Play'}</button>
          <input className="grow" type="range" min={1} max={12} value={state.month + 1} onChange={e => update({ month: +e.target.value - 1, play: false })} />
        </div>
        <div className="row tight" style={{ marginTop: 6 }}>
          <span className="small muted">Layer</span>
          <button className={`small${state.layer === 'sui' ? ' on' : ''}`} onClick={() => update({ layer: 'sui' })}>Water stress</button>
          <button className={`small${state.layer === 'siting' ? ' on' : ''}`} onClick={() => update({ layer: 'siting' })} title="Every watershed colored by the peak-month share of flow your data center spec would take">Your data center</button>
        </div>
      </div>
      <div className="card">
        <h3>Scenario</h3>
        <select value={state.cooling} onChange={e => update({ cooling: e.target.value as Cooling })} style={{ width: '100%' }}>
          {(Object.keys(COOLING_LABELS) as Cooling[]).map(k => <option key={k} value={k}>{COOLING_LABELS[k]}</option>)}
        </select>
        <div className="row" style={{ marginTop: 6 }}>
          <select value={state.power} onChange={e => update({ power: e.target.value as PowerMode })}>
            <option value="current">Current power (Dec 2026)</option>
            <option value="planned">Planned power</option>
            <option value="year">Build-out by year</option>
          </select>
          {state.power === 'year' && <><input className="grow" type="range" min={ds.yearly.years[0]} max={ds.yearly.years[ds.yearly.years.length - 1]} value={state.year} onChange={e => update({ year: +e.target.value })} /><b>{state.year}</b></>}
        </div>
        <label className="row small" style={{ marginTop: 6 }} title={hasClimate ? 'Redistribute each site’s annual water across months by local climate' : 'climate.json not loaded'}>
          <input type="checkbox" checked={state.seasonal} disabled={!hasClimate} onChange={e => update({ seasonal: e.target.checked })} /> Seasonal water use (climate model){!hasClimate && <span className="muted"> · unavailable</span>}
        </label>
      </div>
      <div className="card">
        <h3>Drop a data center</h3>
        <div className="row">
          <button className={state.dropMode ? 'on' : 'primary'} onClick={() => update({ dropMode: !state.dropMode })}>{state.dropMode ? 'Click the map to place · done' : 'Place on map'}</button>
          {state.drops.length > 0 && <button className="small" onClick={() => update({ drops: [], sel: null })}>Clear {state.drops.length}</button>}
        </div>
        <div className="row" style={{ marginTop: 6 }}><span className="grow small">IT power <b>{fmtNum(state.dropMw)} MW</b></span>{ds.constants.size_presets_mw.map(v => <button key={v} className={`small${state.dropMw === v ? ' on' : ''}`} onClick={() => update({ dropMw: v })}>{v}</button>)}</div>
        <input type="range" min={10} max={2000} step={10} value={state.dropMw} onChange={e => update({ dropMw: +e.target.value })} />
        <div className="row tight">{(['dry', 'avg', 'evap'] as const).map(c => <button key={c} className={`small${state.dropCool === c ? ' on' : ''}`} onClick={() => update({ dropCool: c })}>{c === 'evap' ? 'Evaporative' : c === 'dry' ? 'Dry' : 'US avg'} · {DROP_RATE(ds, c)}</button>)}<span className="small muted">L/kWh</span></div>
      </div>
      <div className="card filters">
        <h3>Filters</h3>
        <div className="row tight">
          <select value={state.status} onChange={e => update({ status: e.target.value as AppState['status'] })}><option value="all">All sites</option><option value="operating">Operating</option><option value="planned">Planned</option></select>
          <select value={state.label} onChange={e => update({ label: e.target.value as AppState['label'] })}><option value="all">All cooling</option><option>Evaporative</option><option>Dry</option><option>Hybrid</option><option>Not published</option></select>
          <select value={state.tier} onChange={e => update({ tier: +e.target.value as AppState['tier'] })}><option value={0}>All tiers</option><option value={1}>Tier 1 verified</option><option value={2}>Tier 2 operator rate</option><option value={3}>Tier 3 cooling evidence</option><option value={4}>Tier 4 generic</option></select>
        </div>
        <div className="small muted" style={{ marginTop: 6 }}>Risk threshold: peak share of typical flow at least</div>
        <div className="row tight">
          {[0.01, 0.1, 1].map(t => <button key={t} className={`small${state.thresh === t ? ' on' : ''}`} onClick={() => update({ thresh: t })}>{t}%</button>)}
        </div>
      </div>
    </div>
  );
}
