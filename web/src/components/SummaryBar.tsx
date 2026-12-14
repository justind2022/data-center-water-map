import type { Totals } from '../model/analysis';
import { mgd, fmtNum, pct } from '../util/format';

export default function SummaryBar({ t, thresh, label }: { t: Totals; thresh: number; label: string }) {
  return (
    <div className="summary">
      <div className="tile"><div className="label">Direct water use</div><div className="value">{mgd(t.direct)}</div><div className="sub">million gal/day · {label}</div></div>
      <div className="tile"><div className="label">Indirect (power plants)</div><div className="value">{mgd(t.indirect)}</div><div className="sub">million gal/day</div></div>
      <div className="tile"><div className="label">IT power</div><div className="value">{fmtNum(t.mw)} MW</div><div className="sub">{t.nOperating} operating · {t.n - t.nOperating} planned</div></div>
      <div className="tile"><div className="label">Sites with direct water use ≥ {pct(thresh)} of flow</div><div className="value">{t.nAbove}</div><div className="sub">in their peak month</div></div>
    </div>
  );
}
