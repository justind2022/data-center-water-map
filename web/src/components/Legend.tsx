import type { AppState } from '../state/url';
import { GRID_BREAKS, GRID_RAMP, LABEL_COLOR, STRESS_RAMP, SITING_RAMP, SITING_BINS, waterRadius } from '../model/colors';
import { MONTHS } from '../model/water';
import { fmtNum } from '../util/format';

const SCENARIO_LABEL: Record<string, string> = { dry: 'Dry', evap: 'Evaporative', avg: 'US average' };
const SIZE_KEY = [0.1, 1, 2];

/** Compact map key, bottom right. Longer definitions live in hover titles and on the About page. */
export default function Legend({ state }: { state: AppState }) {
  const own = state.cooling === 'default' || state.cooling === 'evidenced';
  return (
    <div className="legend card">
      {state.dropMode ? (
        <section title="While placing a site: the share of each watershed's typical flow that a site with the Drop a data center settings would use on site in this month.">
          <h4>If you place a {fmtNum(state.dropMw)} MW {state.dropCool === 'evap' ? 'evaporative' : state.dropCool === 'dry' ? 'dry-cooled' : 'US-average'} site: share of flow, {MONTHS[state.month]}</h4>
          <div className="ramp">{SITING_RAMP.map(c => <span key={c} style={{ background: c }} />)}</div>
          <div className="ticks"><span>&lt;{SITING_BINS[0]}%</span><span>{SITING_BINS[2]}%</span><span>{SITING_BINS[4]}%</span><span>≥{SITING_BINS[5]}%</span></div>
        </section>
      ) : state.layer === 'grid' ? (
        <section>
          <h4>Indirect water per kWh</h4>
          <div className="ramp">{GRID_RAMP.map(c => <span key={c} style={{ background: c }} />)}</div>
          <div className="ticks between">{GRID_BREAKS.map(b => <span key={b}>{b}</span>)}</div>
          <div className="note">Water the region’s power plants use to make each kWh of electricity, in L/kWh (2022, excluding hydropower reservoirs). Shading is approximate near grid borders; site popups use each site’s exact grid.</div>
        </section>
      ) : state.layer === 'sui' ? (
        <section title="Share of a typical month's water that is unavailable (dry conditions + consumptive use). USGS, medians of 2010–2020, at each HUC8 watershed's outlet.">
          <h4>Water stress, typical month</h4>
          <div className="ramp">{STRESS_RAMP.map(c => <span key={c} style={{ background: c }} />)}</div>
          <div className="ticks"><span>0 none used</span><span>0.5</span><span>1 fully used</span></div>
        </section>
      ) : (
        <section title="Share of each watershed's typical flow that the data centers in it use on site this month (summed when there are several). Blank watersheds have no data center shown.">
          <h4>Data center share of flow, {MONTHS[state.month]}</h4>
          <div className="ramp">{SITING_RAMP.map(c => <span key={c} style={{ background: c }} />)}</div>
          <div className="ticks"><span>&lt;{SITING_BINS[0]}%</span><span>{SITING_BINS[2]}%</span><span>{SITING_BINS[4]}%</span><span>≥{SITING_BINS[5]}%</span></div>
        </section>
      )}
      <section>
        <h4>Data centers</h4>
        {own ? (
          <div className="keys">
            {(['Evaporative', 'Dry', 'Hybrid'] as const).map(k => <span key={k}><i className="dot" style={{ background: LABEL_COLOR[k] }} />{k}</span>)}
            <span><i className="dot ring" />Verified</span>
          </div>
        ) : (
          <div className="keys one"><span><i className="dot" style={{ background: LABEL_COLOR[SCENARIO_LABEL[state.cooling]] }} />All {SCENARIO_LABEL[state.cooling] === 'US average' ? 'at US average' : SCENARIO_LABEL[state.cooling].toLowerCase()} (scenario)</span></div>
        )}
        <div className="sizes" title="Circle area is proportional to on-site water">
          {SIZE_KEY.map(v => { const r = waterRadius(v * 365e6); return <span key={v}><svg width={2 * r + 2} height={2 * r + 2}><circle cx={r + 1} cy={r + 1} r={r} /></svg>{v}</span>; })}
          <span className="unit">million gal/day</span>
        </div>
      </section>
    </div>
  );
}
