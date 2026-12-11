import type { Dataset } from '../data/types';
import { CYCLES_OF_CONCENTRATION, HYBRID_BASE } from '../model/seasonal';
import { ABOUT_INTRO, AI_DISCLOSURE } from '../content/text';
import { GAL_PER_PERSON_DAY } from '../util/format';

const TIERS = [
  [1, 'Verified', 'The operator reports water for the same buildings Epoch tracks (Google 2026 Environmental Report; SpaceX for Colossus 1). The map shows that number; scenario buttons use a rate calibrated from it.'],
  [2, 'Operator-measured rate', 'Epoch IT power × 50% utilization × a rate the operator measured: Google evaporative pooled 2.05 L/kWh, Meta fleet 0.14, AWS regional 0.06–0.08.'],
  [3, 'Cooling evidence + published rate', 'Cooling type from Epoch’s satellite review or a site-specific source, with EPRI’s rate: 0.2 L/kWh dry or closed-loop, 2.8 evaporative.'],
  [4, 'Generic', 'US-average rate (LBNL, 0.36 L/kWh). Planned sites with no published cooling design only.'],
] as const;

export default function About({ ds }: { ds: Dataset }) {
  const c = ds.constants;
  const count = (t: number) => ds.sites.filter(s => s.p.evidence_tier === t).length;
  return (
    <div className="page"><div className="inner" style={{ maxWidth: 860 }}>
      <h1>About this tool</h1>
      {ABOUT_INTRO ? <p>{ABOUT_INTRO}</p> : <div className="todo">Team introduction to be written (src/content/text.ts → ABOUT_INTRO).</div>}

      <h2 style={{ marginTop: 20 }}>What is on the map</h2>
      <ul>
        <li><b>Sites:</b> the {ds.sites.length} US sites in Epoch AI’s <i>AI data centers</i> dataset ({ds.sites.filter(s => s.p.status === 'operating').length} operating, {ds.sites.filter(s => s.p.status === 'planned').length} planned), with IT power by date from Epoch’s timelines. Coordinates from the U.S. Census Geocoder and OpenStreetMap Nominatim.</li>
        <li><b>Watersheds:</b> {ds.watersheds.features.length} HUC8 units of the USGS Watershed Boundary Dataset. For each, the monthly surface-water supply and use index (SUI, 0–1) and streamflow at the outlet, as medians of water years 2010–2020 from the USGS National Water Availability Assessment.</li>
        <li><b>Share of typical flow:</b> a site’s on-site water in a month divided by the watershed’s typical streamflow volume that month. <b>New stress</b> = typical SUI + that share (capped at 1). USGS defines SUI = 1 − (streamflow − consumptive use) ÷ median monthly streamflow, computed for each month and HUC12, with consumptive use for crop irrigation, thermoelectric power and public supply; 0 means no apparent limitation and 1 total depletion. Adding consumption therefore raises SUI by consumption ÷ median flow, which is the arithmetic used here.</li>
      </ul>

      <h2 style={{ marginTop: 20 }}>How each site’s water is set</h2>
      <table className="data"><thead><tr><th>Tier</th><th>Name</th><th className="num">Sites</th><th>Rule</th></tr></thead>
        <tbody>{TIERS.map(([t, n, d]) => <tr key={t}><td>{t}</td><td>{n}</td><td className="num">{count(t)}</td><td>{d}</td></tr>)}</tbody></table>

      <h2 style={{ marginTop: 20 }}>Formulas and constants</h2>
      <pre className="card" style={{ fontSize: 12.5, overflow: 'auto' }}>{`kWh per year      = IT power (MW) × 1000 × 8,760 h × utilization (${c.utilization})
on-site gallons   = kWh × rate (L/kWh) ÷ ${c.liters_per_gallon.toFixed(3)}
indirect gallons  = kWh × PUE (${c.pue}) × the grid’s L/kWh ÷ ${c.liters_per_gallon.toFixed(3)}   (at power plants; never added to share of flow or stress)
share of flow (m) = 100 × on-site gallons (m) ÷ typical streamflow gallons (m)
new SUI (m)       = min(1, SUI (m) + on-site gallons (m) ÷ typical streamflow gallons (m))
people-equivalent = gallons per day ÷ ${GAL_PER_PERSON_DAY} gal per person per day at home (EPA WaterSense, citing USGS Circular 1441)`}</pre>
      <table className="data"><thead><tr><th>Constant</th><th className="num">Value</th><th>Source</th></tr></thead><tbody>
        <tr><td>Rate, dry or closed-loop cooling</td><td className="num">{c.wue_low_l_per_kwh} L/kWh</td><td>EPRI (2025), 150 MW facility with liquid cooling + dry cooler</td></tr>
        <tr><td>Rate, evaporative cooling</td><td className="num">{c.wue_high_l_per_kwh} L/kWh</td><td>EPRI (2025), same facility with water-cooled chiller</td></tr>
        <tr><td>Rate, US average</td><td className="num">{c.wue_typical_l_per_kwh} L/kWh</td><td>Shehabi et al. (2024), LBNL 2024 US Data Center Energy Usage Report</td></tr>
        <tr><td>Rate, Google evaporative (pooled, measured)</td><td className="num">{c.wue_google_evap_pooled_l_per_kwh} L/kWh</td><td>Google 2026 Environmental Report ÷ estimated 2025 electricity at 7 calibrated sites</td></tr>
        <tr><td>PUE (total ÷ IT electricity)</td><td className="num">{c.pue}</td><td>Shehabi et al. (2024), p. 47: US annual average, 2023. Used for indirect water only</td></tr>
        <tr><td>Indirect water, per kWh of total electricity</td><td className="num">{Math.min(...ds.sites.map(s => s.p.ba_factor_l_per_kwh)).toFixed(2)}–{Math.max(...ds.sites.map(s => s.p.ba_factor_l_per_kwh)).toFixed(2)} L/kWh</td><td>Siddik et al. (2024), 2022 data: water consumed by the power plants supplying each site’s balancing authority (regional grid), including imports, weighted by hourly electricity use. Excludes hydropower reservoir evaporation</td></tr>
        <tr><td>Utilization</td><td className="num">{c.utilization * 100}%</td><td>Shehabi et al. (2024), average capacity utilization</td></tr>
        <tr><td>Seasonal model: cycles of concentration</td><td className="num">{CYCLES_OF_CONCENTRATION}</td><td>Li et al. (2023), arXiv:2304.03271v1: blowdown factor S/(S−1), S = 5</td></tr>
        <tr><td>Seasonal model: hybrid hot-hour threshold</td><td className="num">{ds.climate?.threshold_c ?? 24} °C</td><td>No published source (design choice)</td></tr>
        <tr><td>Seasonal model: hybrid base share</td><td className="num">{HYBRID_BASE}</td><td>No published source (design choice): relative weight of non-hot months</td></tr>
      </tbody></table>

      <h2 style={{ marginTop: 20 }}>Seasonal water-use model (exploratory, Findings Figure 5 only)</h2>
      <p>Everywhere in the tool, each site uses water at the same rate all year. Figure 5 on the Findings page explores an alternative in which each site’s <i>annual</i> water is unchanged but is redistributed across months by local climate: for evaporative sites, by the wet-bulb-temperature curve of Li, Yang, Islam and Ren (2023), <code>WUE = S/(S−1) × (6×10⁻⁵·T³ − 0.01·T² + 0.61·T − 10.4)</code> with T the monthly mean wet-bulb temperature in °F and a floor of 0.01 L/kWh; for hybrid and outside-air sites with evaporative assist (Amazon, Meta Los Lunas, Meta Sarpy, Colossus 1, QTS Richmond 1), by the fraction of hours above {ds.climate?.threshold_c ?? 24} °C; dry sites stay flat. Climate inputs are ERA5 reanalysis hourly data from the Open-Meteo historical API for water years 2010–2020 (the same period as the USGS hydrology), at each site and on a 1° grid for hypothetical sites. The model adds no new measurements; it tests how much the timing of water use matters when the water peak coincides with low flow. Two cautions: the Li et al. curve reaches its 0.01 L/kWh floor below about −4 °C wet-bulb, so winter use at northern evaporative sites is probably understated and summer use overstated by the same amount; and the curve was fitted for one cooling-tower plant, so the seasonal amplitude is indicative, not site-specific.</p>

      <h2 style={{ marginTop: 20 }}>Limitations</h2>
      <ul>
        <li>Coverage is Epoch AI’s {ds.sites.length} largest US AI sites, not all US data centers; lower 48 only.</li>
        <li>Epoch’s IT power is modeled from imagery, permits and filings and can be off by up to about 2×; utilization is one national average (50%).</li>
        <li>Water is modeled for {ds.sites.length - ds.sites.filter(s => s.p.verified).length} of {ds.sites.length} sites with one rate each. EPRI’s dry rate (0.2 L/kWh) is an upper bound for sealed closed-loop designs (operators at Abilene describe near-zero ongoing use; Google’s two verified dry sites measured 0.05 and 0.19 L/kWh).</li>
        <li>Operator rates for Amazon and Meta are water withdrawn; withdrawal is at least as large as consumption.</li>
        <li>A site is compared with the watershed it sits in. Many buy utility water or pump groundwater (Memphis), so the watershed is an exposure proxy, not the actual source. {ds.sites.filter(s => /town|county/.test(s.p.geocode_method)).length} sites are placed at a town or county center.</li>
        <li>Stress and flow are typical-month medians for 2010–2020, not a specific year or drought.</li>
        <li>USGS cautions that in arid basins the median flow is small, so small departures give large SUI values. The same holds for share of flow here: the Abilene watershed’s typical November flow is about 0.9 billion gallons against 43 billion for the Scioto at New Albany, so West Texas sites rank high on share of flow at any plausible rate.</li>
        <li>Indirect water uses the 2022 average of each site’s regional grid. It leaves out companies’ own power purchase agreements and on-site generation, and the power plants can be in other watersheds. A dropped site uses the grid covering most of its watershed, so its region is approximate.</li>
        <li>Indirect water excludes evaporation from hydropower reservoirs. Reservoirs evaporate based on their surface area and climate, not on how much power they generate (Masanet 2026), and almost no new hydropower is being built (EIA: new capacity is mostly solar, batteries, wind and some gas). So new data center load doesn’t add reservoir evaporation. Counting it (all of a reservoir’s evaporation assigned to its dam’s primary purpose, Siddik et al. 2024) would raise the current total from {Math.round(ds.sites.reduce((a, s) => a + s.p.indirect_gal_yr_current, 0) / 365e6)} to {Math.round(ds.sites.reduce((a, s) => a + s.p.indirect_with_reservoir_gal_yr_current, 0) / 365e6)} million gallons a day.</li>
        <li>Indirect water uses LBNL’s national average PUE (1.4) for every site; hyperscale and colocation sites average slightly lower, so this is a modest upper bound. Dry cooling uses more electricity than evaporative cooling (EPRI 2025 describes air-cooled chillers as “less energy efficient”; one measured comparison in Nevada found 6.4–10.2% higher PUE at a non-evaporative site, and company statements claim water-cooled sites use 25–35% less electricity), so dry sites’ indirect water is likely somewhat understated and evaporative sites’ somewhat overstated. We don’t model this because no source gives a consistent figure. (Sources: EPRI 2025; Han et al. 2026.)</li>
        <li>A high share of flow or a stressed watershed shows exposure, not measured harm.</li>
      </ul>

      <h2 style={{ marginTop: 20 }}>Sources</h2>
      <ul className="small">
        <li>Epoch AI (2026). AI data centers [data set], CC BY 4.0. <a href="https://epoch.ai/data/ai-data-centers">epoch.ai/data/ai-data-centers</a></li>
        <li>Miller, O. L., et al. (2024). Water budget results for a water availability assessment across the conterminous United States for water years 2010–2020. USGS. <a href="https://doi.org/10.5066/P1CFYEHO">doi:10.5066/P1CFYEHO</a>; USGS National Water Availability Assessment Data Companion (SUI and streamflow).</li>
        <li>U.S. Geological Survey. Watershed Boundary Dataset, October 2020. ScienceBase item 67082a0fd34e969edc5a1cca.</li>
        <li>Electric Power Research Institute (2025). Fresh water consumption in data centers.</li>
        <li>Shehabi, A., et al. (2024). 2024 United States Data Center Energy Usage Report, LBNL-2001637.</li>
        <li>Google (2026) 2026 Environmental Report; Meta (2026) 2026 Sustainability Report; AWS state sustainability fact sheets (Indiana, Ohio); SpaceX, Memphis / Mid-South (2026).</li>
        <li>Siddik, M. A. B., Shehabi, A., Rao, P., & Marston, L. T. (2024). Spatially and temporally detailed water and carbon footprints of U.S. electricity generation and use. Water Resources Research, 60(12), e2024WR038350. <a href="https://doi.org/10.1029/2024WR038350">doi:10.1029/2024WR038350</a>; data on <a href="https://www.hydroshare.org/resource/2f54448714554f83b9655da108f0fd3f/">HydroShare</a> (CC BY 4.0).</li>
        <li>Masanet, E. (2026). Estimating data center water use: Best practices and critical questions. <a href="https://arxiv.org/abs/2610.04735">arXiv:2610.04735</a> (p. 20, gross vs net reservoir evaporation).</li>
        <li>U.S. EIA (Feb 20, 2026). New U.S. electric generating capacity expected to reach a record high in 2026. <a href="https://www.eia.gov/todayinenergy/detail.php?id=67205">Today in Energy</a>: planned 2026 additions are 51% solar, 28% batteries and 14% wind, plus 6.3 GW of natural gas. Conventional hydropower is 21 MW of 86 GW in the same inventory (<a href="https://www.eia.gov/electricity/data/eia860m/">EIA-860M, December 2025</a>).</li>
        <li>HIFLD Electric Retail Service Territories and Control Areas (grid regions); U.S. EIA, EIA-930 Reference Tables (grid names).</li>
        <li>Han, Y., Li, P., Wierman, A., & Ren, S. (2026). Small bottle, big pipe: Quantifying and addressing the impact of data centers on public water systems. <a href="https://arxiv.org/abs/2603.02705">arXiv:2603.02705</a>.</li>
        <li>Li, P., Yang, J., Islam, M. A., & Ren, S. (2023). Making AI less “thirsty”. arXiv:2304.03271.</li>
        <li>Open-Meteo historical weather API (ERA5 / ERA5-Land reanalysis; Hersbach et al. 2020).</li>
        <li>U.S. Environmental Protection Agency. Statistics and facts (WaterSense). <a href="https://www.epa.gov/watersense/statistics-and-facts">epa.gov/watersense/statistics-and-facts</a>. Citing Dieter, C. A., et al. (2018), Estimated use of water in the United States in 2015, USGS Circular 1441.</li>
        <li>U.S. Census Bureau Geocoder; OpenStreetMap contributors (Nominatim), ODbL. Basemap tiles © Esri, HERE, Garmin, © OpenStreetMap contributors (Esri World Light Gray Canvas).</li>
        <li>Full methods, validation checks and decisions: the project’s methods document and <a href="https://github.com/justind2022/data-center-water-map">github.com/justind2022/data-center-water-map</a>.</li>
      </ul>

      <h2 style={{ marginTop: 20 }}>AI assistance disclosure</h2>
      {AI_DISCLOSURE ? <p>{AI_DISCLOSURE}</p> : <div className="todo">Team disclosure statement to be written (src/content/text.ts → AI_DISCLOSURE). Must state that the web tool’s code was written with AI coding assistance (Claude) under the team’s direction and review, with the professor’s approval; that data selection, methods, assumptions, analysis choices, narration and on-screen text are the team’s own.</div>}
    </div></div>
  );
}
