import type { ReactNode } from 'react';
import type { Dataset, Site } from '../data/types';
import type { AppState } from '../state/url';
import type { WaterResult } from '../model/water';
import { galYr, fmtNum } from '../util/format';
import { Info } from './Info';

const GOOGLE = 'https://sustainability.google/reports/google-2026-environmental-report/';
const META = 'https://sustainability.atmeta.com/asset/2026-sustainability-report/';
const AWS_OHIO = 'https://sustainability.aboutamazon.com/aws-sustainability-fact-sheets/aws-fact-sheet-ohio.pdf';
const AWS_NA = 'https://sustainability.aboutamazon.com/aws-sustainability-fact-sheets/aws-fact-sheet-indiana.pdf';
const EPRI = 'https://restservice.epri.com/publicdownload/000000003002033251/0/Product';
const LBNL = 'https://doi.org/10.71468/P1WC7Q';
const EPOCH = 'https://epoch.ai/data/ai-data-centers';

const LEVEL: Record<number, string> = { 1: 'The operator’s own figure, reported or stated', 2: 'Rate from the operator’s own reports', 3: 'Published rate for this kind of cooling', 4: 'US average rate' };

const Src = ({ href, children = 'Source' }: { href: string; children?: ReactNode }) => <a className="src" href={href} target="_blank" rel="noreferrer">{children} ↗</a>;

const reporter = (url: string | null) => (url?.includes('google') ? 'Google' : url?.includes('meta') ? 'Meta' : url?.includes('spacex') ? 'SpaceX' : 'The operator');

const MS_FACTS = 'https://cdn-dynmedia-1.microsoft.com/is/content/microsoftcorp/microsoft/msc/documents/presentations/CSR/2026-Microsoft-Environmental-Data-Fact-Sheet-PDF.pdf';
const MS_ARIZONA = 'https://local.microsoft.com/wp-content/uploads/2025/10/Microsoft-datacenters-in-Arizona.pdf';
const GOODYEAR_CITY = 'https://www.aztechcouncil.org/microsoft-agrees-to-make-data-centers-air-cooled-amid-water-infrastructure-challenges-in-goodyear/';

/** An operator's (or official's) own words, where the water number rests on a statement rather than a reported figure. */
function Statement({ p }: { p: Site['p'] }): ReactNode {
  const projected = p.statement_kind === 'projected';
  return <>{p.statement_by}{p.statement_year ? ` (${p.statement_year}${projected ? ', projected' : ''})` : projected ? ' (projected)' : ''}: “{p.statement_quote}” {p.statement_url && <Src href={p.statement_url} />}
    {p.statement_gal_yr === 0 ? ' So we count no cooling water.' : projected ? ' This is a projection, not a measurement.' : ' This is a statement, not a measurement.'}
    {p.statement_scope && ` Covers ${p.statement_scope}.`}
    {p.statement_note && <> {p.statement_note}{p.statement_note_url && <> <Src href={p.statement_note_url} /></>}</>}</>;
}

/** Where the water number on screen comes from: one or two sentences and the link behind it. */
function waterSource({ p }: Site, r: WaterResult, state: AppState): ReactNode {
  if (state.cooling === 'avg') return <>Simulated using the average US data center’s rate from Lawrence Berkeley National Lab (LBNL). <Src href={LBNL}>LBNL 2024</Src></>;
  if (state.cooling === 'dry' || state.cooling === 'evap') return <>Simulated using the {state.cooling === 'dry' ? 'dry' : 'evaporative'}-cooling rate from the Electric Power Research Institute (EPRI). <Src href={EPRI}>EPRI 2025</Src></>;
  if (p.verified_kind === 'statement') return <Statement p={p} />;
  if (p.verified && r.basis !== 'reported') return <>Estimated with a rate from this site’s own reported water ({p.reported_year}). {p.reported_source && <Src href={p.reported_source}>{reporter(p.reported_source)} report</Src>}</>;
  if (r.basis === 'reported') return <>{reporter(p.reported_source)} reports {p.reported_source?.includes('spacex') ? `about 820,000 gallons a day for ${p.name} (read in ${p.reported_year})` : `${galYr(p.reported_gal_yr!)} consumed at its ${p.reported_location} campus in ${p.reported_year}`}. {p.reported_source && <Src href={p.reported_source}>{reporter(p.reported_source)} report</Src>}</>;
  if (p.cooling_class === 'evaporative_google_pooled') return <>Estimated with a rate we calculated from 7 other Google sites with cooling towers: the water Google reported, divided by the electricity we estimate they used. <Src href={GOOGLE}>Google 2026 report</Src></>;
  if (p.evidence_tier === 2 && p.rate_basis?.startsWith('Meta')) return <>Estimated with the average Meta reports across its own data centers for 2025. <Src href={META}>Meta 2026 report</Src></>;
  if (p.evidence_tier === 2) { const ohio = !!p.rate_basis?.includes('Ohio'); return <>Estimated with the 2025 average Amazon reports for its {ohio ? 'Ohio' : 'North America'} data centers. <Src href={ohio ? AWS_OHIO : AWS_NA}>AWS fact sheet</Src></>; }
  if (p.name === 'Microsoft Goodyear') return <><b>Upper bound: based on Microsoft’s regional withdrawal rate; consumption is lower.</b> Buildings 1–3 (about 142 MW) use Microsoft’s Phoenix-area rate, 1.19 L/kWh: the water it withdrew there in the year to June 2025 ÷ the electricity it used, adjusted to IT electricity. Building 4 (about 60 MW) uses EPRI’s dry example, 0.2, because the 2023 city agreement requires air cooling from the fourth building on. Together: 0.90. <Src href={MS_FACTS}>Microsoft data, p. 25</Src><Src href={MS_ARIZONA}>Microsoft Arizona</Src><Src href={GOODYEAR_CITY}>City agreement</Src><Src href={EPRI}>EPRI 2025</Src></>;
  if (p.cooling_class === 'mixed') return <>Estimated with EPRI’s example rates: evaporative for Building 1 (47 MW) and dry for the rest (191 MW), weighted by power. <Src href={EPRI}>EPRI 2025</Src></>;
  if (p.evidence_tier === 3) return <>Estimated with an example rate from the Electric Power Research Institute (EPRI) for a data center with {p.cooling_label === 'Evaporative' ? 'water-cooled chillers' : 'liquid cooling and dry coolers'}. <Src href={EPRI}>EPRI 2025</Src></>;
  return <>Estimated with the average US data center’s rate, because this site’s cooling design isn’t public. <Src href={LBNL}>LBNL 2024</Src></>;
}

const epochList = (s: string) => s.split(' + ').filter(x => x !== 'Unknown').map(x => x.toLowerCase()).join(' and ');

function coolingSource({ p }: Site): ReactNode {
  if (p.cooling_evidence) return <>{p.cooling_evidence}. {(p.cooling_sources ?? []).map((u, i, a) => <Src key={u} href={u}>{a.length > 1 ? `Source ${i + 1}` : 'Source'}</Src>)}</>;
  const known = epochList(p.epoch_cooling);
  if (!known) return <>No public information on this site’s cooling design yet.</>;
  return <>Epoch AI, which tracks these sites, mainly from satellite images, identifies {known} equipment, which {known.includes('evaporative') ? 'cools by evaporating water' : 'releases heat to the outside air and uses little water'}.{p.epoch_cooling.includes('Unknown') ? ' Part of the site is still unknown.' : ''} <Src href={EPOCH}>Epoch AI</Src></>;
}

/** A report we found but don't use for the number, and why. */
const CONTEXT: Record<string, string> = {
  'whole campus; Epoch tracks only part': 'covers the whole campus, including buildings outside the AI site on this map',
  'older campus; Epoch shows no AI building running in 2025': 'is for 2025, before Epoch AI estimates the AI buildings on this map were running',
  'older campus; Epoch AI building ran only from Dec 2025': 'is for 2025, and Epoch AI estimates the AI buildings here only started that December',
  'same buildings; first partial year of operation': 'covers only part of a year: Epoch AI estimates the site started in fall 2025',
};

const PLACED: Record<string, string> = {
  census_address: 'Placed at its street address.', osm_address: 'Placed at its street address.', osm_address_approx: 'Placed near its street address (approximate).',
  osm_town: 'Placed at its town, not its exact address.', osm_county: 'Placed at its county, not its exact address.',
};

export default function Evidence({ site, r, ds, state }: { site: Site; r: WaterResult; ds: Dataset; state: AppState }) {
  const p = site.p; const ws = ds.wsByHuc8.get(p.huc8);
  const scenario = state.cooling !== 'default' && state.cooling !== 'evidenced';
  return (
    <div className="evidence">
      <h4>Where does the water number come from?</h4>
      <p>{waterSource(site, r, state)}</p>
      {r.basis === 'reported' && p.pre_ai_share != null && <p>This campus used water before its first AI building: {p.pre_ai_mgal} million gallons in {p.pre_ai_year}, {Math.round(p.pre_ai_share * 100)}% of the {p.reported_year} figure. <Src href={p.pre_ai_source_url!}>{p.pre_ai_source}</Src><Src href={GOOGLE}>Google 2026 report, p. 97</Src></p>}
      {p.reported_is_context && p.reported_gal_yr != null && <p>{reporter(p.reported_source)} also reports {p.reported_gal_yr > 0 ? `${galYr(p.reported_gal_yr)} consumed` : 'zero water consumed'} in {p.reported_location} for {p.reported_year}. We don’t use that figure because it {CONTEXT[p.reported_scope ?? ''] ?? 'covers different buildings'}. {p.reported_source && <Src href={p.reported_source} />}</p>}
      {!scenario && <p className="level">Evidence level <b>{p.evidence_tier} of 4</b>: {LEVEL[p.evidence_tier].replace(/^[A-Z](?=[a-z])/, x => x.toLowerCase())} <Info about="evidence levels">
        How directly we know a site’s water use, from strongest to weakest:
        <ol>{[1, 2, 3, 4].map(t => <li key={t}>{t === p.evidence_tier ? <b>{LEVEL[t]}</b> : LEVEL[t]}</li>)}</ol>
      </Info></p>}
      <h4>How do we know the cooling type?</h4>
      <p>{coolingSource(site)}</p>
      <h4>Where is it?</h4>
      <p>{p.address?.trim() ? <>{p.address.trim()}. </> : ''}{PLACED[p.geocode_method] ?? ''} It’s in the {ws?.outlet_name} watershed, which collects water from {fmtNum(ws?.upstream_km2 ?? 0)} km² of land.</p>
      <p className="tech">Technical details: WUE {r.wue} L/kWh · {ds.constants.utilization * 100}% utilization · USGS watershed code (HUC8) {p.huc8}</p>
    </div>
  );
}
