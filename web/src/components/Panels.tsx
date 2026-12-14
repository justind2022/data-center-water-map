import type { ReactNode } from 'react';
import type { Dataset, Site, WatershedProps } from '../data/types';
import type { AppState, Drop } from '../state/url';
import { MONTHS, peak, DRY_LOW_MEASURED_L_PER_KWH, isUpperBound, shownCooling, waterFor, type Cooling, type WaterResult } from '../model/water';
import { DROP_RATE, indirectTimesDirect, shareCounts, totals } from '../model/analysis';
import { SHARE_LABEL, directOnlyNote } from '../content/labels';
import { galYr, mgd, mgdParts, oneIn, mw as fmw, pct, sui as fsui, fmtNum, people, galMonth, timesFlow } from '../util/format';
import { ShareBars, SuiLines, ShapeBars } from './charts';
import GridMix from './GridMix';
import CoolingTypes from './CoolingTypes';
import { Fold, Info } from './Info';
import { HL } from '../content/highlights';
import { forSite } from '../state/methods';
import { FormulaLink, PanelMethodsLink } from '../state/nav';
import Evidence from './Evidence';
import { cityState, ownerName } from '../util/place';
import { peakText } from '../util/peak';
import { LABEL_COLOR } from '../model/colors';

const INDIRECT_LEAD = 'Water consumed at power plants to supply this site’s electricity, estimated from its';
const INDIRECT_NOTE = `${INDIRECT_LEAD} regional grid.`;

// Notes behind the ⓘ icons: what the number means in plain words, then a link to the formula and sources on Methods and sources.

const onSiteNote = (r: WaterResult) => <>Water used at the data center itself, mostly for cooling: <b>{galYr(r.directGalYr)}</b>. Water used to generate its electricity is counted separately, as indirect water use.<FormulaLink /></>;

function shareNote(r: WaterResult, note: string) {
  const pk = peak(r.pct);
  return <>
    {pk.value > 0 && <>In {MONTHS[pk.month]}, its peak month, this site would use about {pk.value < 100 ? <><b>1 gallon of every {oneIn(pk.value)}</b> that normally flow</> : <><b>{timesFlow(pk.value)} times</b> the water that normally flows</>} out of its watershed (the land that drains to the same river). </>}This compares sizes only: the water may come from a utility or wells.
    <p>{note}</p><FormulaLink />
  </>;
}
const STRESS_NOTE = <>How short on water this watershed normally is that month, from <b>0</b> (no shortage) to <b>1</b> (fully depleted). It rises in dry months and with consumptive use: water that crops, power plants and public water systems use up.<FormulaLink /></>;

const INDIRECT_HOW = <>This is an estimate based on the regional grid’s mix of power plants. It doesn’t account for a site’s own generators or power contracts. The plants can be in other watersheds, so this isn’t counted in direct % of flow or water stress.<FormulaLink /></>;

/** "2027-03" -> "Mar 2027" */
const monthYear = (d: string) => (/^\d{4}-\d{2}/.test(d) ? `${MONTHS[+d.slice(5, 7) - 1]} ${d.slice(0, 4)}` : d);

const PeopleLine = ({ gal }: { gal: number }) => (gal > 0 ? <p>about what <b>{people(gal)}</b> use at home</p> : null);

/** All water in one block: the total, then its two parts. Gallons only: the total is never compared with a river, since power plants can draw on others. */
function WaterUse({ hl, direct, indirect, directInfo, indirectInfo, children }: { hl?: string; direct: number; indirect: number; directInfo: ReactNode; indirectInfo: ReactNode; children?: ReactNode }) {
  const part = mgdParts(direct, indirect);
  return (
    <section className="block" data-hl={hl}>
      <div className="fig-label">Water use, direct + indirect</div>
      <div className="fig-value">{isFinite(indirect) ? <>{part(direct + indirect)} <span className="fig-unit">million gal/day</span></> : 'n/a'}</div>
      <dl className="split">
        <div><dt>Direct, at the site <Info about="direct water use">{directInfo}</Info></dt><dd>{part(direct)}</dd></div>
        {children}
        <div><dt>Indirect, at power plants <Info about="indirect water use">{indirectInfo}<FormulaLink /></Info></dt><dd>{isFinite(indirect) ? part(indirect) : 'n/a'}</dd></div>
        <PeopleLine gal={indirect} />
      </dl>
    </section>
  );
}

/** Direct water use next to the river: the peak-month figure and its chart, under one heading. */
function FlowShare({ r, month, note, upperBound }: { r: WaterResult; month: number; note: string; upperBound?: boolean }) {
  const pk = peakText(r.pct);
  return (
    <section className="block" data-hl={HL.siteFlow}>
      <div className="fig-label">{SHARE_LABEL} <Info about={SHARE_LABEL}>{shareNote(r, note)}</Info></div>
      <div className="fig-value">{pk.share} {pk.month ? <span className="fig-unit">{upperBound ? `upper bound, in ${pk.month}` : `in ${pk.month}, its peak month`}</span> : <span className="fig-unit">{pk.share === 'n/a' ? 'no streamflow data here' : 'uses no cooling water'}</span>}</div>
      {pk.month && <><div className="chart-head"><span className="key"><i />{MONTHS[month]} (selected)</span></div><ShareBars pct={r.pct} month={month} height={130} /></>}
    </section>
  );
}

/** Stress before and after, as a chart and as this month's numbers. */
function StressDetail({ r, ws, month }: { r: WaterResult; ws: WatershedProps | undefined; month: number }) {
  return (
    <>
      <h3>Water stress by month <Info about="water stress">{STRESS_NOTE}</Info></h3>
      <p className="fig-sub">Adds only this site’s direct water use. Indirect water isn’t included, because the power plants can be in other watersheds.</p>
      <SuiLines before={ws?.sui ?? []} after={r.newSui} month={month} />
      <dl className="kv">
        <dt>Stress in {MONTHS[month]}</dt><dd>{fsui(ws?.sui[month])} typical → {fsui(r.newSui[month])} with this site’s direct water</dd>
        <dt>Direct water used in {MONTHS[month]}</dt><dd>{galMonth(r.monthlyGal[month])}</dd>
        <dt>Typical flow in {MONTHS[month]}</dt><dd>{ws?.median_flow_gal[month] ? galMonth(ws.median_flow_gal[month] as number) : 'n/a'}</dd>
      </dl>
    </>
  );
}

export function SitePanel({ site, r, ds, state, onClose, onZoom }: { site: Site; r: WaterResult; ds: Dataset; state: AppState; onClose: () => void; onZoom: () => void }) {
  const p = site.p; const ws = ds.wsByHuc8.get(p.huc8); const pk = peak(r.pct); const m = state.month;
  const operating = r.mw > 0;
  const scenario = state.cooling !== 'default' && state.cooling !== 'evidenced';
  const cooling = shownCooling(site, state.cooling);
  const reported = r.basis === 'reported';
  const withdrawalRate = isUpperBound(site, state.cooling);
  const upperBound = p.cooling_label === 'Dry' && p.evidence_tier === 3 && !reported && !scenario && r.wue > DRY_LOW_MEASURED_L_PER_KWH;
  return (
    <div className="detail">
      <div data-hl={HL.siteHead}>
      <div className="row head"><h2 className="grow">{p.name}</h2><button className="small" onClick={onZoom}>Zoom</button><button className="small" onClick={onClose}>Close</button></div>
      <div className="muted">{[ownerName(p.owner), cityState(p)].filter(Boolean).join(' · ')}</div>
      <div className="muted">{operating ? <><b>{fmtNum(r.mw)} MW</b> of IT power</> : 'Not operating yet'}{p.mw_planned > r.mw && <> <span className="nowrap">({fmtNum(p.mw_planned)} MW planned{p.planned_by ? ` by ${monthYear(p.planned_by)}` : ''})</span></>}</div>
      <div className="badges">
        <span className="badge"><span className="swatch" style={{ background: LABEL_COLOR[cooling] }} />{cooling === p.cooling_label ? cooling : `${cooling} (simulated; actual: ${p.cooling_label})`}</span>
        <Info about={`${cooling} cooling`}><CoolingTypes types={[cooling]} /></Info>
        {!operating && <span className="badge">Planned</span>}
        <span className={`badge ${reported ? 'ok' : 'est'}`}>{reported ? (p.verified_kind === 'statement' ? 'Verified: stated' : 'Verified: reported') : 'Estimated'}</span>
        <Info about={reported ? 'verified water' : 'this estimate'}>
          {reported ? p.verified_kind === 'statement'
              ? <>The operator, or a local official or city record, has said how much water this site uses{p.statement_kind === 'projected' ? ' or is projected to use' : ''}. It’s their figure, not our estimate, but it isn’t a meter reading. The quote is under Evidence and sources.</>
              : <>The operator reported water use for this campus{p.reported_year ? ` (${p.reported_year})` : ''}, so this is its figure, not our estimate. The source is under Evidence and sources.</>
            : <>{scenario ? <>A simulation, not how the site really runs: its water use with {state.cooling === 'dry' ? 'dry cooling' : state.cooling === 'evap' ? 'evaporative cooling' : 'the average US data center’s water rate'}.</> : p.verified ? <>The operator’s own figure, turned into a rate and applied to the power shown here.</> : <>We found no published water use for just these buildings, so this is our estimate.</>}
              <FormulaLink /></>}
        </Info>
      </div>
      </div>
      <WaterUse hl={HL.siteWater} direct={r.directGalYr} indirect={r.indirectGalYr} directInfo={onSiteNote(r)} indirectInfo={INDIRECT_NOTE}>
        <PeopleLine gal={r.directGalYr} />
        {withdrawalRate && <p>Upper bound <Info about="this upper bound">Upper bound: based on Microsoft’s regional withdrawal rate; consumption is lower.</Info></p>}
        {upperBound && <p>Likely high <Info about="why this is likely high">
            The real number is probably lower: the rates we have from operators’ reports for sites we class as dry are all lower than the one used here.
            <p>At the lowest of them, this site would use {mgd(r.directGalYr * DRY_LOW_MEASURED_L_PER_KWH / r.wue)} million gal/day, {pct(pk.value * DRY_LOW_MEASURED_L_PER_KWH / r.wue)} of typical flow at its peak.</p><FormulaLink /></Info></p>}
      </WaterUse>
      <FlowShare r={r} month={m} note={directOnlyNote(indirectTimesDirect(ds))} upperBound={withdrawalRate} />
      {r.seasonalShape && <><h3>Seasonal model: relative monthly water use</h3><ShapeBars shape={r.seasonalShape} /><div className="hint">Annual total unchanged; months redistributed by local climate (see Methods and sources).</div></>}
      <Fold title="Direct water’s effect on stress" hl={HL.siteStress}><StressDetail r={r} ws={ws} month={m} /></Fold>
      <Fold title="Where its electricity comes from" hl={HL.siteGrid}>
        <p>{INDIRECT_LEAD} <span className="nowrap">regional grid. <Info about="indirect water use">{INDIRECT_HOW}</Info></span></p>
        <GridMix grid={ds.gridMix.grids[p.ba]} fuels={ds.gridMix.fuel_groups} />
      </Fold>
      <Fold title="Evidence and sources" hl={HL.siteEvidence}>
        <Evidence site={site} r={r} ds={ds} state={state} />
      </Fold>
      {operating && <PanelMethodsLink to={{ ...forSite(p.id), hash: 'sites' }} />}
    </div>
  );
}

export function DropPanel({ drop, r, ws, ds, state, drops, onChange, onRemove, onClose, onSelect }: {
  drop: Drop; r: WaterResult; ws: WatershedProps | undefined; ds: Dataset; state: AppState;
  drops: { d: Drop; r: WaterResult; ws: WatershedProps | undefined }[];
  onChange: (p: Partial<Drop>) => void; onRemove: () => void; onClose: () => void; onSelect: (id: string) => void;
}) {
  const m = state.month;
  const coolName = (c: Drop['cool']) => (c === 'evap' ? 'Evaporative' : c === 'dry' ? 'Dry' : 'US average');
  return (
    <div className="detail">
      <div className="row head"><h2 className="grow">Hypothetical data center</h2><button className="small" onClick={onRemove}>Remove</button><button className="small" onClick={onClose}>Close</button></div>
      <div className="muted">{ws ? `${ws.outlet_name} watershed` : 'Outside the mapped watersheds'} · drag the marker to move</div>
      <div className="badges">
        <span className="badge est">Estimated</span>
        <Info about="this estimate">Our estimate for the size and cooling you picked. It shows exposure (how big the site’s use is next to the watershed’s flow), not proof of harm.
          <FormulaLink /></Info>
      </div>
      <div className="drop-settings">
        <div className="row"><span className="grow">IT power <b>{fmtNum(drop.mw)} MW</b></span>{ds.constants.size_presets_mw.map(v => <button key={v} className={`small${drop.mw === v ? ' on' : ''}`} onClick={() => onChange({ mw: v })}>{v}</button>)}</div>
        <input type="range" min={10} max={2000} step={10} value={drop.mw} aria-label="IT power" onChange={e => onChange({ mw: +e.target.value })} />
        <div className="row tight"><span className="grow">Cooling</span>{(['dry', 'avg', 'evap'] as const).map(c => <button key={c} className={`small${drop.cool === c ? ' on' : ''}`} title={`${DROP_RATE(ds, c)} L/kWh`} onClick={() => onChange({ cool: c })}>{coolName(c)}</button>)}</div>
      </div>
      <WaterUse direct={r.directGalYr} indirect={r.indirectGalYr} directInfo={onSiteNote(r)} indirectInfo={INDIRECT_NOTE}><PeopleLine gal={r.directGalYr} /></WaterUse>
      <FlowShare r={r} month={m} note={directOnlyNote(indirectTimesDirect(ds))} />
      {r.seasonalShape && <><h3>Seasonal model: relative monthly water use</h3><ShapeBars shape={r.seasonalShape} /></>}
      {drops.length > 1 && <>
        <h3>Compare your data centers</h3>
        <table className="data compare"><thead><tr><th>Site</th><th className="num">Water</th><th className="num">Peak direct % of flow</th><th className="num">Peak stress</th></tr></thead>
          <tbody>{drops.map(x => { const k = peak(x.r.pct), ks = peak(x.r.newSui); return (
            <tr key={x.d.id} className={x.d.id === drop.id ? 'on' : ''} onClick={() => onSelect(x.d.id)}>
              <td>{x.ws?.outlet_name ?? 'n/a'}<div className="muted">{fmtNum(x.d.mw)} MW, {coolName(x.d.cool)}</div></td><td className="num">{mgd(x.r.directGalYr)}</td><td className="num">{x.ws && k.value >= 0 ? <>{pct(k.value)}<div className="muted">{MONTHS[k.month]}</div></> : 'n/a'}</td><td className="num">{x.ws && ks.value >= 0 ? <>{fsui(ks.value)}<div className="muted">{MONTHS[ks.month]}</div></> : 'n/a'}</td>
            </tr>); })}</tbody></table>
        <div className="fig-sub">Water in million gal/day</div>
      </>}
      <Fold title="Direct water’s effect on stress" value={ws ? `${fsui(ws.sui[m])} → ${fsui(r.newSui[m])}` : 'n/a'}><StressDetail r={r} ws={ws} month={m} /></Fold>
      <Fold title="Where its electricity comes from">
        {ws ? <><p>{INDIRECT_LEAD} <span className="nowrap">regional grid. <Info about="indirect water use">{INDIRECT_HOW}</Info></span></p><GridMix grid={ds.gridMix.grids[ws.ba]} fuels={ds.gridMix.fuel_groups} approximate /></> : <p>No grid region outside the mapped watersheds.</p>}
      </Fold>
    </div>
  );
}

/** Nothing selected: the totals for the sites on the map, in the site panel's layout. Follows the current scenario and filters. */
export function EmptyPanel({ ds, cooling, sites, results, label, onOpen }: { ds: Dataset; cooling: Cooling; sites: Site[]; results: Map<string, WaterResult>; label: string; onOpen: (id: string) => void }) {
  const total = ds.sites.filter(s => s.p.mw_current > 0).length;
  const { direct, indirect } = totals(sites, results);
  const verified = sites.filter(s => results.get(s.p.id)!.basis === 'reported'); const stated = verified.filter(s => s.p.verified_kind === 'statement').length;
  // the same sites under the best estimate, so a "what if" shows how far it moves the total
  const best = sites.reduce((a, s) => a + waterFor(s, { cooling: 'default', power: 'current', year: 2026, seasonal: false }, ds).directGalYr, 0);
  const diff = (direct - best) / 365 / 1e6;
  const peaks = sites.map(s => ({ s, v: peak(results.get(s.p.id)!.pct).value })).filter(x => x.v >= 0).sort((a, b) => a.v - b.v);
  const top = peaks[peaks.length - 1];
  return (
    <div className="detail">
      <div data-hl={HL.overviewTitle}>
      <h2>Largest US AI data centers</h2>
      <div className="muted">{sites.length === total ? `All ${total} operating sites` : `${sites.length} of ${total} operating sites`}{label && <> · <b>{label}</b></>}</div>
      </div>
      {!sites.length ? <p>No sites match the filters.</p> : (
        <>
          <WaterUse hl={HL.overviewWater} direct={direct} indirect={indirect} directInfo={<>Water used at the data centers themselves, mostly for cooling.{verified.length > 0 && <> For {verified.length} of these sites we use the operator’s own figure ({verified.length - stated} reported, {stated} from statements or projections); the rest are our estimates.</>}<FormulaLink /></>} indirectInfo={<>Water consumed at power plants to supply these sites’ electricity, estimated from their regional grids. Those plants can be in other watersheds, so it isn’t counted in direct % of flow or water stress.</>}>
            <PeopleLine gal={direct} />
            {Math.abs(diff) >= 0.05 && <p>{diff > 0 ? '▲' : '▼'} {fmtNum(Math.abs(diff), 1)} million gal/day {diff > 0 ? 'more' : 'less'} than with actual cooling</p>}
          </WaterUse>
          {top && <section className="block" data-hl={HL.overviewFlow}>
            <div className="fig-label">{SHARE_LABEL} <Info about={SHARE_LABEL}>How big each operating site’s direct water use is next to the water that normally flows out of its watershed, in the month when that share is highest. This compares sizes only: the water may come from a utility or wells. Sites that use no cooling water count as under 0.01%.<FormulaLink /></Info></div>
            <div className="fig-sub">Operating sites by peak month; planned sites not included</div>
            <dl className="share-counts">{shareCounts(sites, results).map(c => <div key={c.label}><dt>{c.label}</dt><dd><b>{c.n}</b> of {sites.length}</dd></div>)}</dl>
            <div className="fig-sub">Highest: {pct(top.v)} at <button type="button" className="link" onClick={() => onOpen(top.s.p.id)}>{top.s.p.name}</button>{isUpperBound(top.s, cooling) && ' (upper bound)'}</div>
          </section>}
        </>
      )}
      {/* Selection wording follows Epoch's methodology page (linked), read 2026-12-13: "We mostly prioritize AI data centers by computing capacity"; sites "run hardware specialized for AI". */}
      <Fold title="Which data centers are included?" hl={HL.overviewIncluded}>
        <p>Large US data centers that run AI, from Epoch AI’s dataset, which mostly prioritizes the ones with the most computing power. The map shows the <b>{total}</b> that Epoch estimates are operating as of December 2026. Another {ds.sites.length - total} are planned or being built, and not shown.</p>
        <p><b>Not included:</b> many smaller AI sites, data centers that don’t specialize in AI, and Alaska and Hawaii, which our river data doesn’t cover.</p>
        <p><a href="https://epoch.ai/data/data-centers-documentation/methodology" target="_blank" rel="noreferrer">How Epoch AI picks sites ↗</a></p>
      </Fold>
      <Fold title="How to use the map">
        <dl className="kv howto">
          <dt>Click a circle</dt><dd>to see that data center’s water use and the evidence behind it</dd>
          <dt>Hover over the map</dt><dd>for each watershed’s water stress and river flow</dd>
          <dt>Month</dt><dd>drag the slider or press Play to see the year</dd>
          <dt>Color the map</dt><dd>by water stress, direct water use as a % of typical flow, or indirect water</dd>
          <dt>Simulate cooling</dt><dd>recalculate water use as if every site were dry-cooled, evaporative, or at the US average rate</dd>
          <dt>Drop a data center</dt><dd>place your own anywhere; drop two to compare</dd>
        </dl>
      </Fold>
      <PanelMethodsLink to={{ cSection: 'Overview panel', hash: 'claims' }} />
    </div>
  );
}
export { fmw };
