import type { ReactNode } from 'react';
import type { Dataset } from '../data/types';
import { indirectTimesDirect } from '../model/analysis';
import { SHARE_LABEL, directOnlyNote } from '../content/labels';
import type { AppState } from '../state/url';
import { GRID_BREAKS, GRID_RAMP, LABEL_COLOR, STRESS_RAMP, SITING_RAMP, SITING_BINS, waterRadius } from '../model/colors';
import { MONTHS } from '../model/water';
import CoolingTypes from './CoolingTypes';
import { How, Info } from './Info';

const SIMULATED: Record<string, string> = { dry: 'Dry', evap: 'Evaporative', avg: 'US average' };
const SIZE_KEY = [0.1, 1, 2];

const Ramp = ({ colors }: { colors: readonly string[] }) => <div className="ramp">{colors.map(c => <span key={c} style={{ background: c }} />)}</div>;

const FLOW_HOW = <How>Direct water use ÷ median monthly streamflow at the HUC8 watershed’s outlet (USGS, 2010–2020). Assumes sites use water at the same rate all year.</How>;
const ShareScale = () => <><Ramp colors={SITING_RAMP} /><div className="ticks"><span>&lt;{SITING_BINS[0]}%</span><span>{SITING_BINS[2]}%</span><span>{SITING_BINS[4]}%</span><span>≥{SITING_BINS[5]}%</span></div></>;

/** Map key, bottom right: what the watershed colors mean for the current view, then the circles. */
export default function Legend({ state, ds }: { state: AppState; ds: Dataset }) {
  const onSite = <p>{directOnlyNote(indirectTimesDirect(ds))}</p>;
  const own = state.cooling === 'default' || state.cooling === 'evidenced';
  const month = MONTHS[state.month];
  const simulated = SIMULATED[state.cooling];
  const section = (title: string, note: ReactNode, scale: ReactNode) => <section><h4>{title} <Info about={title}>{note}</Info></h4>{scale}</section>;
  return (
    <div className="legend card">
      {state.dropMode ? section(`Your site’s direct water use, % of typical flow in ${month}`,
        <>How much of the water that normally flows out of each watershed your data center would use on site, at the size and cooling you picked. Darker means a bigger share.{onSite}{FLOW_HOW}</>, <ShareScale />)
      : state.layer === 'grid' ? section('Indirect water use per kWh',
        <>How much water power plants use to supply each kilowatt-hour (kWh) of electricity used in a region, including electricity brought in from other regions. Darker means more water for the same electricity.
          <How>Liters consumed per kWh, 2022 average for each regional grid (Siddik et al. 2024), excluding evaporation from hydropower reservoirs. A watershed split between two grids gets the color of the one covering most of it. Each data center’s own number uses the grid at its exact location.</How></>,
        <><Ramp colors={GRID_RAMP} /><div className="ticks between">{GRID_BREAKS.map(b => <span key={b}>{b}</span>)}</div><div className="unit">liters per kWh</div></>)
      : state.layer === 'sui' ? section(`Water stress in ${month}`,
        <>How short on water each watershed normally is that month, before adding any data centers on this map. It rises when rivers run low and when crops, power plants and public water systems use up water.
          <How>USGS surface-water supply and use index (SUI) = 1 − (streamflow − consumptive use) ÷ median streamflow. Medians for 2010–2020 at each HUC8 watershed’s outlet.</How></>,
        <><Ramp colors={STRESS_RAMP} /><div className="ticks"><span>0<br />no shortage</span><span className="end">1<br />none left</span></div></>)
      : section(`${SHARE_LABEL}, ${month}`,
        <>How much of the water that normally flows out of each watershed its data centers use on site, added together. Blank watersheds have no data center shown.{onSite}{FLOW_HOW}</>, <ShareScale />)}
      <section>
        <h4>Data centers <Info about="cooling types"><CoolingTypes types={own ? ['Evaporative', 'Dry', 'Hybrid'] : [simulated]} constants={ds.constants} /></Info></h4>
        {own ? (
          <div className="keys">
            {(['Evaporative', 'Dry', 'Hybrid'] as const).map(k => <span key={k}><i className="dot" style={{ background: LABEL_COLOR[k] }} />{k}</span>)}
            <span><i className="dot ring" />Verified</span>
          </div>
        ) : (
          <div className="keys one"><span><i className="dot" style={{ background: LABEL_COLOR[simulated] }} />All {simulated === 'US average' ? 'at US average' : simulated.toLowerCase()} (simulated)</span></div>
        )}
        <div className="size-title">Circle size = direct water use</div>
        <div className="sizes">
          {SIZE_KEY.map(v => { const r = waterRadius(v * 365e6); return <span key={v}><svg width={2 * r + 2} height={2 * r + 2}><circle cx={r + 1} cy={r + 1} r={r} /></svg>{v}</span>; })}
          <span>million gal/day</span>
        </div>
      </section>
    </div>
  );
}
