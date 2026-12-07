import type { AppState } from '../state/url';
import { LABEL_COLOR, STRESS_RAMP, SITING_BINS } from '../model/colors';
import { fmtNum } from '../util/format';

export default function Legend({ state }: { state: AppState }) {
  return (
    <div className="legend card">
      {state.layer === 'sui' ? (
        <>
          <h3>Water stress index, typical month</h3>
          <div className="ramp">{STRESS_RAMP.map(c => <span key={c} style={{ background: c }} />)}</div>
          <div className="row small muted" style={{ justifyContent: 'space-between' }}><span>0 · none used</span><span>0.5</span><span>1 · fully used</span></div>
          <div className="hint">Share of a typical month's water that is unavailable (dry conditions + consumptive use). USGS, 2010–2020 medians, HUC8 outlets.</div>
        </>
      ) : (
        <>
          <h3>Your {fmtNum(state.dropMw)} MW {state.dropCool === 'evap' ? 'evaporative' : state.dropCool === 'dry' ? 'dry-cooled' : 'US-average'} data center: peak share of typical flow</h3>
          <div className="ramp">{STRESS_RAMP.map(c => <span key={c} style={{ background: c }} />)}</div>
          <div className="row small muted" style={{ justifyContent: 'space-between' }}><span>&lt;{SITING_BINS[0]}%</span><span>{SITING_BINS[2]}%</span><span>{SITING_BINS[4]}%</span><span>≥{SITING_BINS[5]}%</span></div>
          <div className="hint">Highest month of on-site water as a share of the watershed's typical monthly streamflow.</div>
        </>
      )}
      <div className="row small" style={{ marginTop: 8, gap: 10 }}>
        {(['Evaporative', 'Dry', 'Hybrid', 'Not published'] as const).map(k => <span key={k}><span className="swatch" style={{ background: LABEL_COLOR[k] }} />{k}</span>)}
      </div>
      <div className="row small muted" style={{ marginTop: 4, gap: 10 }}>
        <span><span className="swatch" style={{ background: '#fff', borderColor: '#191919', boxShadow: 'none' }} />Verified</span>
        <span><span className="swatch" style={{ background: '#fff', border: '2px dashed #9c9c9c', boxShadow: 'none' }} />Planned</span>
        <span>Size = IT power</span>
      </div>
    </div>
  );
}
