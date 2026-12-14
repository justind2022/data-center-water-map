import type { Dataset } from '../data/types';
import { allResults } from '../model/analysis';
import { peakText } from '../util/peak';
import { CASE_TEXT } from '../content/text';
import { SHOW_CASE_STUDIES } from '../config';
import { mgd, fmtNum, sui as fsui } from '../util/format';

const CASES = [
  { key: 'memphis' as const, title: 'Memphis, Tennessee: Colossus 1 and 2', ids: ['colossus_1', 'colossus_2'],
    angle: 'Largest site in the set; one building with operator-reported water; watershed on the map vs the actual source (Memphis Sand aquifer via MLGW).',
    sources: [['SpaceX, Memphis / Mid-South (Sept 2026)', 'https://www.spacex.com/Mid-South'], ['Daily Memphian, xAI power bills', 'https://dailymemphian.com/article/58474/analyzing-xai-mlgw-bills'], ['E&E News, water reuse plant paused (May 2026)', 'https://www.eenews.net/articles/xai-sidelines-major-water-reuse-project-as-ipo-looms/'], ['WREG, xAI to resume recycling plant (June 2026)', 'https://wreg.com/news/local/xai-to-resume-construction-on-wastewater-recycling-facility-memphis-mayor-says/']] },
  { key: 'westTexas' as const, title: 'West Texas: Stargate Abilene and CoreWeave Helios', ids: ['openai_stargate_abilene', 'coreweave_helios'],
    angle: 'Dry-cooled sites with the highest shares of flow in the set because their watersheds carry little water. Operators describe sealed closed-loop cooling, so the EPRI dry rate is an upper bound.',
    sources: [['OpenAI, Building the compute infrastructure (closed-loop cooling)', 'https://openai.com/index/building-the-compute-infrastructure-for-the-intelligence-age/'], ['Compute Atlas, Stargate Abilene', 'https://www.compute-atlas.com/facilities/stargate-abilene-tx'], ['EPRI 2025, Fresh water consumption in data centers', 'https://restservice.epri.com/publicdownload/000000003002033251/0/Product']] },
  { key: 'nebraska' as const, title: 'Nebraska: Google Lincoln vs Omaha and Papillion', ids: ['google_lincoln', 'google_omaha', 'google_papillion'],
    angle: 'Same operator and cooling design, same state. Omaha and Papillion share a watershed on the Missouri River; Lincoln is in a much smaller one. Nebraska passed a water and power reporting law in 2026.',
    sources: [['Google 2026 Environmental Report', 'https://sustainability.google/reports/google-2026-environmental-report/'], ['Grist, Nebraska wants data centers to come clean about water (2026)', 'https://grist.org/climate-energy/nebraska-wants-data-centers-to-come-clean-about-water-usage/'], ['Nebraska Examiner (July 2026)', 'https://nebraskaexaminer.com/2026/07/09/data-centers-can-guzzle-serious-water-as-some-nebraskans-worry-tech-giants-seek-solutions/']] },
];

/** Placeholder page until the case studies are written. */
function ComingSoon() {
  return (
    <div className="page"><div className="inner">
      <h1>Case studies</h1>
      <div className="cases">{CASES.map(c => <div className="figure soon" key={c.key}><h2>{c.title}</h2><p className="muted">Case study coming soon.</p></div>)}</div>
    </div></div>
  );
}

export default function Cases(props: { ds: Dataset; onOpen: (id: string) => void }) {
  return SHOW_CASE_STUDIES ? <CaseStudies {...props} /> : <ComingSoon />;
}

function CaseStudies({ ds, onOpen }: { ds: Dataset; onOpen: (id: string) => void }) {
  const R = allResults(ds, { cooling: 'default', power: 'current', year: 2026, seasonal: false });
  return (
    <div className="page"><div className="inner">
      <h1>Case studies</h1>
      <p className="muted">Numbers are the tool's best estimate (reported water where available, otherwise estimated; current power). Click a site name to open it on the map.</p>
      <div className="cases">
        {CASES.map(c => (
          <div className="figure" key={c.key} style={{ margin: 0 }}>
            <h3>{c.title}</h3>
            <div className="small muted" style={{ marginBottom: 8 }}>{c.angle}</div>
            <table className="data"><thead><tr><th>Site</th><th>Cooling</th><th className="num">MW</th><th className="num">Water</th><th className="num">Peak share</th><th className="num">Peak stress</th></tr></thead>
              <tbody>{c.ids.map(id => { const s = ds.siteById.get(id)!; const r = R.get(id)!; const pk = peakText(r.pct); const ws = ds.wsByHuc8.get(s.p.huc8); const ps = ws ? Math.max(...ws.sui.map(v => v ?? 0)) : null; return (
                <tr key={id}><td><a onClick={() => onOpen(id)} style={{ cursor: 'pointer' }}>{s.p.name}</a>{r.basis === 'reported' && <span className="badge ok" style={{ marginLeft: 4 }}>verified</span>}</td><td>{s.p.cooling_label}</td><td className="num">{fmtNum(r.mw)}</td><td className="num">{mgd(r.directGalYr)}</td><td className="num">{pk.share} {pk.month}</td><td className="num">{fsui(ps)}</td></tr>); })}</tbody></table>
            <div className="hint">Direct water use in million gal/day. Watershed: {c.ids.map(id => ds.wsByHuc8.get(ds.siteById.get(id)!.p.huc8)?.outlet_name).filter((v, i, a) => a.indexOf(v) === i).join('; ')}.</div>
            {CASE_TEXT[c.key] ? <p style={{ marginTop: 10 }}>{CASE_TEXT[c.key]}</p> : <div className="todo" style={{ marginTop: 10 }}>Team narrative to be written (src/content/text.ts → CASE_TEXT.{c.key}).</div>}
            <div className="small" style={{ marginTop: 8 }}><b>Sources</b><ul style={{ margin: '4px 0 0', paddingLeft: 18 }}>{c.sources.map(([t, u]) => <li key={u}><a href={u} target="_blank" rel="noreferrer">{t}</a></li>)}</ul></div>
          </div>
        ))}
      </div>
    </div></div>
  );
}
