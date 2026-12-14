import type { Dataset } from '../data/types';
import SOURCES from '../content/sources.json';
import { SHOW_FINDINGS } from '../config';

/** What the numbers can't tell you. Definitions and constants are in the calculation and the claims table. */
export function Limitations({ ds }: { ds: Dataset }) {
  const sites = ds.sites.filter(s => s.p.mw_current > 0); // the sites on the map
  return (
      <details className="section">
      <summary><h2>Limitations</h2><span className="muted small">What the numbers can’t tell you</span></summary>
      {SHOW_FINDINGS && <><h2 style={{ marginTop: 20 }}>Seasonal water-use model (exploratory, Findings Figure 5 only)</h2>
      <p>Everywhere in the tool, each site uses water at the same rate all year. Figure 5 on the Findings page explores an alternative in which each site’s <i>annual</i> water is unchanged but is redistributed across months by local climate: for evaporative sites, by the wet-bulb-temperature curve of Li, Yang, Islam and Ren (2023), <code>WUE = S/(S−1) × (6×10⁻⁵·T³ − 0.01·T² + 0.61·T − 10.4)</code> with T the monthly mean wet-bulb temperature in °F and a floor of 0.01 L/kWh; for hybrid and outside-air sites with evaporative assist (Amazon, Meta Los Lunas, Meta Sarpy, Colossus 1, QTS Richmond 1), by the fraction of hours above {ds.climate?.threshold_c ?? 24} °C; dry sites stay flat. Climate inputs are ERA5 reanalysis hourly data from the Open-Meteo historical API for water years 2010–2020 (the same period as the USGS hydrology), at each site and on a 1° grid for hypothetical sites. The model adds no new measurements; it tests how much the timing of water use matters when the water peak coincides with low flow. Two cautions: the Li et al. curve reaches its 0.01 L/kWh floor below about −4 °C wet-bulb, so winter use at northern evaporative sites is probably understated and summer use overstated by the same amount; and the curve was fitted for one cooling-tower plant, so the seasonal amplitude is indicative, not site-specific.</p></>}

      <ul>
        <li>Coverage is the {sites.length} operating US sites Epoch AI tracks, not all US data centers; lower 48 only.</li>
        <li>Epoch’s IT power is modeled from imagery, permits and filings. Epoch says an estimate is within a factor of 1.4 of the real value about 80% of the time, so some are further off. Utilization is one national figure (50%) that LBNL assumes.</li>
        <li>Water is modeled for {sites.filter(s => !s.p.verified).length} of {sites.length} sites with one rate each. EPRI’s dry rate (0.2 L/kWh) is an upper bound for the remaining sealed closed-loop sites: Google’s two measured dry sites come out at 0.05 and 0.19 L/kWh (Google 2026 Environmental Report ÷ our estimate of their electricity).</li>
        <li>Google’s pooled rate uses only reported water, never statements. Microsoft Goodyear’s first three buildings use Microsoft’s Phoenix-area withdrawal rate, so its water is an upper bound.</li>
        <li>Amazon’s rates are water withdrawn, which is at least as large as consumption. Meta’s rate is water consumed (2026 Sustainability Report).</li>
        <li>A site is compared with the watershed it sits in. Many buy utility water or pump groundwater (Memphis), so the watershed is an exposure proxy, not the actual source. {sites.filter(s => /town|county/.test(s.p.geocode_method)).length} sites are placed at a town or county center.</li>
        <li>Every site is assumed to use water at the same rate all year.</li>
        <li>Stress and flow are typical-month medians for 2010–2020, not a specific year or drought.</li>
        <li>USGS cautions that in arid basins the median flow is small, so small departures give large SUI values. The same holds for direct water use as a % of typical flow here: the Abilene watershed’s typical November flow is about 0.9 billion gallons against 43 billion for the Scioto at New Albany, so the same amount of water is a much larger share there.</li>
        <li>Indirect water uses the 2022 average of each site’s regional grid. It leaves out companies’ own power purchase agreements and on-site generation, and the power plants can be in other watersheds. A dropped site uses the grid covering most of its watershed, so its region is approximate.</li>
        <li>Indirect water excludes evaporation from hydropower reservoirs. Reservoirs evaporate based on their surface area and climate, not on how much power they generate (Masanet 2026), and almost no new hydropower is being built (EIA: new capacity is mostly solar, batteries, wind and some gas). So new data center load doesn’t add reservoir evaporation. Counting it (all of a reservoir’s evaporation assigned to its dam’s primary purpose, Siddik et al. 2024) would raise the current total from {Math.round(ds.sites.reduce((a, s) => a + s.p.indirect_gal_yr_current, 0) / 365e6)} to {Math.round(ds.sites.reduce((a, s) => a + s.p.indirect_with_reservoir_gal_yr_current, 0) / 365e6)} million gallons a day.</li>
        <li>Indirect water uses LBNL’s national average PUE (1.4) for every site; hyperscale and colocation sites average slightly lower, so this is a modest upper bound. Dry cooling uses more electricity than evaporative cooling (EPRI 2025 describes air-cooled chillers as “less energy efficient”; one measured comparison in Nevada found 6.4–10.2% higher PUE at a non-evaporative site, and company statements claim water-cooled sites use 25–35% less electricity), so dry sites’ indirect water is likely somewhat understated and evaporative sites’ somewhat overstated. We don’t model this because no source gives a consistent figure. (Sources: EPRI 2025; Han et al. 2026.)</li>
        <li>A high direct % of flow or a stressed watershed shows exposure, not measured harm.</li>
      </ul>

      </details>
  );
}

/** Every reference, generated by scripts/build-sources.mjs. */
export function Sources() {
  return (
      <details className="section">
      <summary><h2>Sources</h2><span className="muted small">{SOURCES.entries.length} references, grouped by what they were used for</span></summary>
      <p className="small muted">Every source behind the map, checked by a script (web/scripts/build-sources.mjs). Code and data: <a href="https://github.com/justind2022/data-center-water-map">github.com/justind2022/data-center-water-map</a>.</p>
      {SOURCES.groups.map(g => (
        <div key={g}>
          <h3 style={{ marginTop: 14 }}>{g}</h3>
          <ul className="sources">{SOURCES.entries.filter(e => e.group === g).map(e => (
            <li key={e.citation}>{e.citation}{' '}
              {e.url ? <a href={e.url} target="_blank" rel="noreferrer">link</a> : <span className="muted">(no link recorded)</span>}
              {'more' in e && e.more?.map((u, i) => <span key={u}>{' · '}<a href={u} target="_blank" rel="noreferrer">link {i + 2}</a></span>)}
              <div className="muted">Used for: {e.used_for}</div>
            </li>))}</ul>
        </div>))}
      </details>
  );
}
