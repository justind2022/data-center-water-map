import type { ReactNode } from 'react';
import type { Dataset } from '../data/types';
import type { AppState } from '../state/url';
import { MONTHS, type Cooling } from '../model/water';
import { DROP_RATE } from '../model/analysis';
import { fmtNum } from '../util/format';
import CoolingTypes from './CoolingTypes';
import { How, Info } from './Info';

import { SHARE_LABEL, SHARE_LABEL_SHORT } from '../content/labels';
const LAYERS: [AppState['layer'], string][] = [['sui', 'Water stress'], ['impact', SHARE_LABEL_SHORT], ['grid', 'Indirect water']];
/** One best estimate, then the three what-ifs. ("Best estimate, modeled for every site" is on Findings only.) */
const SCENARIOS: [Cooling, string][] = [['default', 'Actual cooling'], ['dry', 'All dry'], ['avg', 'All US average'], ['evap', 'All evaporative']];
const DROP_COOLING: [AppState['dropCool'], string][] = [['dry', 'Dry'], ['avg', 'US average'], ['evap', 'Evaporative']];

/** A row (or grid) of buttons where exactly one is on. */
function Choice<T extends string>({ label, options, value, onChange, columns }: { label: string; options: [T, ReactNode][]; value: T; onChange: (v: T) => void; columns: number }) {
  return (
    <div className="choice" role="group" aria-label={label} style={{ gridTemplateColumns: `repeat(${columns}, 1fr)` }}>
      {options.map(([v, text]) => <button key={v} type="button" className={v === value ? 'on' : ''} aria-pressed={v === value} onClick={() => onChange(v)}>{text}</button>)}
    </div>
  );
}

export default function Controls({ ds, state, shown, update }: { ds: Dataset; state: AppState; shown: number; update: (p: Partial<AppState>) => void }) {
  const total = ds.sites.filter(s => s.p.mw_current > 0).length;
  const filtered = state.label !== 'all' || state.verified;
  return (
    <div className="controls">
      <div className="card">
        <h3>Color the map by <Info about="map colors">
          <b>Water stress:</b> how short on water each watershed normally is that month, before adding any data centers on this map.<br />
          <b>{SHARE_LABEL}:</b> how much water its data centers use on site, next to the water that normally flows out of it.<br />
          <b>Indirect water:</b> how much water each region’s power plants use per kWh of electricity.
          <How>Stress is the USGS supply and use index (SUI) and flow is median monthly streamflow, both 2010–2020 at each HUC8 watershed’s outlet. Indirect water is from Siddik et al. (2024), 2022 data.</How>
        </Info></h3>
        <Choice label="Color the map by" options={LAYERS} value={state.layer} onChange={layer => update({ layer })} columns={3} />
        <div className="month">
          <span>Month: <b>{MONTHS[state.month]}</b></span>
          <button type="button" onClick={() => update({ play: !state.play })}>{state.play ? 'Pause' : 'Play'}</button>
          <input type="range" min={1} max={12} value={state.month + 1} aria-label="Month" onChange={e => update({ month: +e.target.value - 1, play: false })} />
        </div>
        {state.layer === 'grid' && !state.dropMode && <div className="note">Indirect water is a yearly average, so the colors don’t change by month.</div>}
      </div>
      <div className="card">
        <h3>Simulate different cooling <Info about="simulating cooling">
          <b>Actual cooling</b> uses what each site really has: its operator’s own figure (reported or stated), or our estimate for its cooling type. The others are simulations that recalculate every site as if it were cooled the same way.
          <CoolingTypes types={['Evaporative', 'Dry', 'US average']} constants={ds.constants} />
        </Info></h3>
        <Choice label="Simulate different cooling" options={SCENARIOS} value={state.cooling} onChange={cooling => update({ cooling })} columns={2} />
      </div>
      <div className="card">
        <h3>Drop a data center</h3>
        {state.dropMode ? <>
          <p>Pick a size and cooling, then <b>click anywhere on the map</b>.</p>
          <div className="row tight"><span className="grow nowrap" title="Electricity for the computers (IT power)">Power <b>{fmtNum(state.dropMw)} MW</b></span>{ds.constants.size_presets_mw.map(v => <button key={v} type="button" className={`small${state.dropMw === v ? ' on' : ''}`} onClick={() => update({ dropMw: v })}>{v}</button>)}</div>
          <input type="range" min={10} max={2000} step={10} value={state.dropMw} aria-label="IT power" onChange={e => update({ dropMw: +e.target.value })} />
          <Choice label="Cooling" options={DROP_COOLING.map(([c, name]) => [c, <span key={c} title={`${DROP_RATE(ds, c)} L/kWh`}>{name}</span>])} value={state.dropCool} onChange={dropCool => update({ dropCool })} columns={3} />
          <button type="button" className="wide-btn" onClick={() => update({ dropMode: false })}>Cancel</button>
        </> : <div className="row">
          <button type="button" className="primary grow" onClick={() => update({ dropMode: true })}>{state.drops.length ? 'Place another' : 'Place one on the map'}</button>
          {state.drops.length > 0 && <button type="button" onClick={() => update({ drops: [], sel: null })}>Clear {state.drops.length}</button>}
        </div>}
      </div>
      <div className="card">
        <h3>Filter sites</h3>
        <select value={state.label} aria-label="Cooling type" onChange={e => update({ label: e.target.value as AppState['label'] })}><option value="all">All cooling types</option><option>Evaporative</option><option>Dry</option><option>Hybrid</option></select>
        <div className="check">
          <label><input type="checkbox" checked={state.verified} onChange={e => update({ verified: e.target.checked })} />Verified sites only</label>
          <Info about="verified sites">Sites where we use the operator’s own figure for its water use: either <b>reported</b>, or a direct <b>statement</b> or projection. They have a dark ring on the map.</Info>
        </div>
        {filtered && <div className="note">Showing {shown} of {total} sites · <button type="button" className="link" onClick={() => update({ label: 'all', verified: false })}>Show all</button></div>}
      </div>
    </div>
  );
}
