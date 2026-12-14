import type { Dataset } from '../data/types';
import SOURCES from '../content/sources.json';
import { useContext, type ReactNode } from 'react';
import { GAL_PER_PERSON_DAY, mgd } from '../util/format';
import { DRY_LOW_MEASURED_L_PER_KWH } from '../model/water';
import { LEVEL_LABEL, siteRows, sitesCsv } from '../model/sitesCsv';
import { ALL_SOURCES, claimsUsing, filterSources } from '../model/methodsFilter';
import { CLEAR_CLAIMS, CLEAR_SOURCES } from '../state/methods';
import { downloadText } from './Figure';
import { Chip, Cite, FilterBar, Go, PageContext } from './methodsPage';
import { SHOW_FINDINGS } from '../config';

/** Formulas, shared numbers and assumptions: the one place the map's notes point to. */
export function Calculation({ ds }: { ds: Dataset }) {
  const c = ds.constants; const L = c.liters_per_gallon.toFixed(3);
  const n = (f: (p: Dataset['sites'][number]['p']) => boolean) => ds.sites.filter(s => s.p.mw_current > 0 && f(s.p)).length;
  const numbers: [string, string, ReactNode][] = [
    ['Utilization', `${c.utilization * 100}%`, <>how hard the computers run on average, as assumed by <Cite id="lbnl-2024">LBNL 2024</Cite></>],
    ['PUE', `${c.pue}`, <>a site’s total electricity ÷ its IT electricity, US average, <Cite id="lbnl-2024">LBNL 2024</Cite></>],
    ['Dry rate', `${c.wue_low_l_per_kwh} L/kWh`, <>a 150 MW example with liquid cooling and dry coolers, <Cite id="epri-2025">EPRI 2025</Cite></>],
    ['Evaporative rate', `${c.wue_high_l_per_kwh} L/kWh`, <>a similar example with water-cooled chillers, <Cite id="epri-2025">EPRI 2025</Cite></>],
    ['US average rate', `${c.wue_typical_l_per_kwh} L/kWh`, <>used only when simulating cooling or placing your own site, <Cite id="lbnl-2024">LBNL 2024</Cite></>],
    ['Google’s rate', `${c.wue_google_evap_pooled_l_per_kwh} L/kWh`, <>our calculation: water reported at 7 Google sites with cooling towers ÷ our estimate of their electricity, <Cite id="google-2026">Google 2026</Cite></>],
    ['Lowest dry rate', `${DRY_LOW_MEASURED_L_PER_KWH} L/kWh`, <>our calculation for Google Storey County, behind “Likely high” in the site panels, <Cite id="google-2026">Google 2026</Cite></>],
    ['Home water use', `${GAL_PER_PERSON_DAY} gallons`, <>per person per day, for “about what … people use at home”, <Cite id="epa-2026">EPA 2026</Cite></>],
  ];
  const rows = siteRows(ds); const sum = (k: 'directMgd' | 'indirectMgd') => mgd(rows.reduce((t, r) => t + r[k], 0) * 365e6);
  return (
    <>
    <div className="calc">
      <div>
        <h3>Formulas</h3>
        <ol>
          <li><b>Electricity (IT kWh)</b> = <Cite id="epoch-data">IT power in MW</Cite> × 1,000 × 8,760 hours × utilization</li>
          <li><b>Direct (on-site) gallons</b> = IT kWh × water rate (WUE, source in each site’s panel on the map) ÷ {L} liters per gallon. For verified sites, the operator’s own figure instead</li>
          <li><b>% of typical flow</b> = direct gallons ÷ <Cite id="usgs-water-budget">median monthly streamflow</Cite> at the watershed’s outlet</li>
          <li><b>Indirect (off-site) gallons</b> = IT kWh × PUE × <Cite id="siddik-2024-data">the grid’s water factor</Cite> ÷ {L}</li>
          <li><b>Water stress</b> = 1 − (streamflow − water used up) ÷ median streamflow, the USGS <Cite id="usgs-stress-definition">supply and use index</Cite>. A site adds its direct % of typical flow, up to 1</li>
        </ol>
        <h3>Evidence levels</h3>
        <ul className="plain">
          <li><b>{LEVEL_LABEL.reported}</b> ({n(p => p.verified_kind === 'reported')}): the operator’s reported water for the same buildings</li>
          <li><b>{LEVEL_LABEL.stated}</b> ({n(p => p.verified_kind === 'statement')}): a direct statement or projection for that site, quoted in its panel</li>
          <li><b>{LEVEL_LABEL.operatorRate}</b> ({n(p => p.evidence_tier === 2)}): our estimate, with a rate from the operator’s own reports</li>
          <li><b>{LEVEL_LABEL.publishedRate}</b> ({n(p => p.evidence_tier === 3)}): our estimate, with a published rate for this kind of cooling</li>
        </ul>
      </div>
      <div>
        <h3>Shared numbers</h3>
        <table className="data numbers"><tbody>{numbers.map(([name, value, from]) => <tr key={name}><th scope="row">{name}</th><td className="nowrap"><b>{value}</b></td><td>{from}</td></tr>)}</tbody></table>
        <h3>Assumptions</h3>
        <ul>
          <li>Each site uses water at the same rate all year (our assumption).</li>
          <li>A typical month is the median of that month over 2010–2020, at the outlet of the site’s <Cite id="usgs-watersheds">HUC8 watershed</Cite>.</li>
          <li>Grid water factors are <Cite id="siddik-2024">2022 averages for each regional grid</Cite>, without evaporation from hydropower reservoirs (our choice, explained under <Go to={{ hash: 'limitations' }}>Limitations</Go>).</li>
          <li>The steps on the map’s color scales are round numbers we chose, not risk levels.</li>
        </ul>
      </div>
    </div>
    <p className="csv"><button type="button" className="link" onClick={() => downloadText('data_center_water_sites.csv', sitesCsv(ds))}>Download all sites (CSV)</button>
      <span className="muted">Inputs and results for the {rows.length} operating sites on the map. They add up to the overview totals: {sum('directMgd')} million gallons a day on site and {sum('indirectMgd')} off site.</span></p>
    </>
  );
}

/** What the numbers can't tell you. Definitions and constants are in the calculation and the claims table. */
export function Limitations({ ds, open }: { ds: Dataset; open: boolean }) {
  const sites = ds.sites.filter(s => s.p.mw_current > 0); // the sites on the map
  return (
      <details className="section" open={open}>
      <summary><h2>Limitations</h2><span className="muted small">What the numbers can’t tell you</span></summary>
      {SHOW_FINDINGS && <><h2 style={{ marginTop: 20 }}>Seasonal water-use model (exploratory, Findings Figure 5 only)</h2>
      <p>Everywhere in the tool, each site uses water at the same rate all year. Figure 5 on the Findings page explores an alternative in which each site’s <i>annual</i> water is unchanged but is redistributed across months by local climate: for evaporative sites, by the wet-bulb-temperature curve of Li, Yang, Islam and Ren (2023), <code>WUE = S/(S−1) × (6×10⁻⁵·T³ − 0.01·T² + 0.61·T − 10.4)</code> with T the monthly mean wet-bulb temperature in °F and a floor of 0.01 L/kWh; for hybrid and outside-air sites with evaporative assist (Amazon, Meta Los Lunas, Meta Sarpy, Colossus 1, QTS Richmond 1), by the fraction of hours above {ds.climate?.threshold_c ?? 24} °C; dry sites stay flat. Climate inputs are ERA5 reanalysis hourly data from the Open-Meteo historical API for water years 2010–2020 (the same period as the USGS hydrology), at each site and on a 1° grid for hypothetical sites. The model adds no new measurements; it tests how much the timing of water use matters when the water peak coincides with low flow. Two cautions: the Li et al. curve reaches its 0.01 L/kWh floor below about −4 °C wet-bulb, so winter use at northern evaporative sites is probably understated and summer use overstated by the same amount; and the curve was fitted for one cooling-tower plant, so the seasonal amplitude is indicative, not site-specific.</p></>}

      <ul>
        <li>Coverage is the {sites.length} operating US sites <Cite id="epoch-data">Epoch AI</Cite> tracks, not all US data centers; lower 48 only.</li>
        <li>Epoch’s IT power is modeled from imagery, permits and filings. <Cite id="epoch-methodology">Epoch says</Cite> an estimate is within a factor of 1.4 of the real value about 80% of the time, so some are further off. Utilization is one national figure (50%) that <Cite id="lbnl-2024">LBNL</Cite> assumes.</li>
        <li>Water is modeled for {sites.filter(s => !s.p.verified).length} of {sites.length} sites with one rate each. <Cite id="epri-2025">EPRI’s dry rate</Cite> (0.2 L/kWh) is an upper bound for the remaining sealed closed-loop sites: Google’s two measured dry sites come out at 0.05 and 0.19 L/kWh (<Cite id="google-2026">Google 2026</Cite> ÷ our estimate of their electricity).</li>
        <li>Google’s pooled rate uses only reported water, never statements. Microsoft Goodyear’s first three buildings use <Cite id="microsoft-2026-data-sheet">Microsoft’s Phoenix-area withdrawal rate</Cite>, so its water is an upper bound.</li>
        <li>Amazon’s rates (<Cite id="aws-2026-ohio">Ohio</Cite>, <Cite id="aws-2026-indiana">North America</Cite>) are water withdrawn, which is at least as large as consumption. Meta’s rate is water consumed (<Cite id="meta-2026-report">2026 sustainability report</Cite>).</li>
        <li>A site is compared with the watershed it sits in. Many buy utility water or pump groundwater (Memphis), so the watershed is an exposure proxy, not the actual source. {sites.filter(s => /town|county/.test(s.p.geocode_method)).length} sites are placed at a town or county center.</li>
        <li>Every site is assumed to use water at the same rate all year.</li>
        <li><Cite id="usgs-water-budget">Stress and flow</Cite> are typical-month medians for 2010–2020, not a specific year or drought.</li>
        <li><Cite id="usgs-stress-definition">USGS cautions</Cite> that in arid basins the median flow is small, so small departures give large SUI values. The same holds for direct water use as a % of typical flow here: the Abilene watershed’s typical November flow is about 0.9 billion gallons against 43 billion for the Scioto at New Albany, so the same amount of water is a much larger share there.</li>
        <li>Indirect water uses the <Cite id="siddik-2024-data">2022 average</Cite> of each site’s regional grid. It leaves out companies’ own power purchase agreements and on-site generation, and the power plants can be in other watersheds. A dropped site uses the grid covering most of its watershed, so its region is approximate.</li>
        <li>Indirect water excludes evaporation from hydropower reservoirs. Reservoirs evaporate based on their surface area and climate, not on how much power they generate (<Cite id="masanet-2026">Masanet 2026</Cite>), and almost no new hydropower is being built (<Cite id="eia-2026-new-capacity">EIA</Cite>: new capacity is mostly solar, batteries, wind and some gas). So new data center load doesn’t add reservoir evaporation. Counting it (all of a reservoir’s evaporation assigned to its dam’s primary purpose, <Cite id="siddik-2024">Siddik et al. 2024</Cite>) would raise the current total from {Math.round(ds.sites.reduce((a, s) => a + s.p.indirect_gal_yr_current, 0) / 365e6)} to {Math.round(ds.sites.reduce((a, s) => a + s.p.indirect_with_reservoir_gal_yr_current, 0) / 365e6)} million gallons a day.</li>
        <li>Indirect water uses LBNL’s national average PUE (1.4) for every site; hyperscale and colocation sites average slightly lower, so this is a modest upper bound. Dry cooling uses more electricity than evaporative cooling (EPRI 2025 describes air-cooled chillers as “less energy efficient”; one measured comparison in Nevada found 6.4–10.2% higher PUE at a non-evaporative site, and company statements claim water-cooled sites use 25–35% less electricity), so dry sites’ indirect water is likely somewhat understated and evaporative sites’ somewhat overstated. We don’t model this because no source gives a consistent figure. (Sources: <Cite id="epri-2025">EPRI 2025</Cite>; <Cite id="han-2026">Han et al. 2026</Cite>.)</li>
        <li>A high direct % of flow or a stressed watershed shows exposure, not measured harm.</li>
      </ul>

      </details>
  );
}

const count = (n: number, unit: string) => `${n} ${unit}${n === 1 ? '' : 's'}`;

/** Every reference, generated by scripts/build-sources.mjs. */
export function Sources() {
  const { m, set } = useContext(PageContext);
  const shown = filterSources(m); const filtered = Object.keys(CLEAR_SOURCES).some(k => m[k as keyof typeof CLEAR_SOURCES]);
  return (
    <>
      <p className="small muted">Every source behind the map, checked by a script (web/scripts/build-sources.mjs). Code and data: <a href="https://github.com/justind2022/data-center-water-map">github.com/justind2022/data-center-water-map</a>.</p>
      <FilterBar label="Search sources" query={m.rQ} onQuery={rQ => set({ rQ })} count={`${shown.length} of ${ALL_SOURCES.length} sources`} active={filtered} onClear={() => set(CLEAR_SOURCES)}>
        <Chip name="Group" value={m.rGroup} options={SOURCES.groups} onChange={rGroup => set({ rGroup })} />
      </FilterBar>
      <div className="source-scroll" tabIndex={0} role="region" aria-label="Sources">
        {SOURCES.groups.filter(g => shown.some(e => e.group === g)).map(g => (
          <div key={g}>
            <h3>{g}</h3>
            <ul className="sources">{shown.filter(e => e.group === g).map(e => { const used = claimsUsing(e.id); return (
              <li key={e.id} id={`source-${e.id}`} className={m.hash === `source-${e.id}` ? 'target' : ''}>{e.citation}{' '}
                <a href={e.url} target="_blank" rel="noreferrer">link</a>
                {e.more?.map((u, i) => <span key={u}>{' · '}<a href={u} target="_blank" rel="noreferrer">link {i + 2}</a></span>)}
                <div className="muted">Used for: {e.used_for}. Used in {used ? <Go to={{ ...CLEAR_CLAIMS, cSource: e.id, hash: 'claims' }}>{count(used, 'claim')}</Go> : count(0, 'claim')} · {count(e.sites.length, 'site')}</div>
              </li>); })}</ul>
          </div>))}
        {!shown.length && <p className="none">No sources match these filters.</p>}
      </div>
    </>
  );
}
