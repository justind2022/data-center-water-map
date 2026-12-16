import type { Dataset } from '../data/types';
import { CASES_HEADING, CASE_TEXT } from '../content/text';
import { SHOW_CASE_STUDIES } from '../config';
import newAlbanyPhoto from '../assets/cases/new-albany.jpg';
import memphisPhoto from '../assets/cases/memphis.jpg';
import goodyearPhoto from '../assets/cases/goodyear.jpg';

/**
 * One block per case: its photo, the photo credit, and the sites it opens on the map.
 * The words of each case (title and paragraphs) are team-written and live in src/content/text.ts (CASE_TEXT).
 * Photos are public-domain aerial images from the USDA National Agriculture Imagery Program (NAIP), via the USGS National Map.
 */
const CASES: { key: keyof typeof CASE_TEXT; photo: string; alt: string; credit: string; ids: string[] }[] = [
  { key: 'newAlbany', photo: newAlbanyPhoto, alt: 'Aerial photo of the Google data center campus in New Albany, Ohio',
    credit: 'Aerial photo: USDA National Agriculture Imagery Program, May 2023.', ids: ['google_new_albany'] },
  { key: 'memphis', photo: memphisPhoto, alt: 'Aerial photo of the building in Memphis, Tennessee that is now Colossus 1',
    credit: 'Aerial photo: USDA National Agriculture Imagery Program, October 2021, before this building became Colossus 1.', ids: ['colossus_1', 'colossus_2'] },
  { key: 'goodyear', photo: goodyearPhoto, alt: 'Aerial photo of the Microsoft data center campus in Goodyear, Arizona',
    credit: 'Aerial photo: USDA National Agriculture Imagery Program, September 2023.', ids: ['microsoft_goodyear'] },
];

/** Placeholder page, shown only while SHOW_CASE_STUDIES is false. */
function ComingSoon() {
  return (
    <div className="page"><div className="inner">
      <h1>{CASES_HEADING}</h1>
      <div className="cases">{CASES.map(c => <div className="card soon" key={c.key}><h2>{CASE_TEXT[c.key].title}</h2><p className="muted">Case study coming soon.</p></div>)}</div>
    </div></div>
  );
}

export default function Cases(props: { ds: Dataset; onOpen: (id: string) => void }) {
  return SHOW_CASE_STUDIES ? <CaseStudies {...props} /> : <ComingSoon />;
}

function CaseStudies({ ds, onOpen }: { ds: Dataset; onOpen: (id: string) => void }) {
  return (
    <div className="page"><div className="inner">
      <h1>{CASES_HEADING}</h1>
      <div className="cases">
        {CASES.map(c => {
          const text = CASE_TEXT[c.key];
          const sites = c.ids.map(id => ds.siteById.get(id)).filter(s => s !== undefined);
          return (
            <article className="card case" key={c.key}>
              <h2>{text.title}</h2>
              <figure>
                <div className="case-photo"><img src={c.photo} alt={c.alt} /></div>
                <figcaption>{c.credit}</figcaption>
                {sites.length > 0 && (
                  <div className="case-links">
                    <span>Open on the map:</span>
                    {sites.map(s => <button className="small" key={s.p.id} onClick={() => onOpen(s.p.id)}>{s.p.name}</button>)}
                  </div>
                )}
              </figure>
              <div className="case-text">{text.paragraphs.map((p, i) => <p key={i}>{p}</p>)}</div>
            </article>
          );
        })}
      </div>
    </div></div>
  );
}
