import { OVERVIEW } from '../content/overview';
import { AI_DISCLOSURE, CONTRIBUTIONS } from '../content/text';

const REPO = 'https://github.com/justind2022/data-center-water-map';

/** First tab: takeaways, goals, why it matters, the team, the code and the AI statement. All narrative is the team's own (src/content/overview.ts, text.ts). */
export default function Overview({ onOpenMap }: { onOpenMap: () => void }) {
  const { takeaways, goals, why } = OVERVIEW;
  return (
    <div className="page"><div className="inner overview">
      <header className="hero">
        <h1>Upstream<span>Data Center Water Map</span></h1>
        <button type="button" className="primary" onClick={onOpenMap}>Open the map</button>
      </header>

      <section>
        <h2>{takeaways.heading}</h2>
        <div className="pair">{takeaways.items.map((t, i) => <div className="takeaway" key={t}><h3>Takeaway {i + 1}</h3><p>{t}</p></div>)}</div>
      </section>

      <section>
        <h2>{goals.heading}</h2>
        <div className="pair">{goals.items.map(g => <div className="box" key={g.title}><h3>{g.title}</h3><p>{g.text}</p></div>)}</div>
      </section>

      <section>
        <h2>{why.heading}</h2>
        {why.paragraphs.map(t => <p key={t}>{t}</p>)}
      </section>

      <section>
        <h2>Team contributions</h2>
        <p>{CONTRIBUTIONS.intro}</p>
        <div className="pair">
          {CONTRIBUTIONS.people.map(p => (
            <div className="box" key={p.name}>
              <h3>{p.name}</h3>
              <div className="who">{p.detail}<br /><a href={`mailto:${p.email}`}>{p.email}</a></div>
              <ul>{p.items.map(i => <li key={i}>{i}</li>)}</ul>
            </div>
          ))}
        </div>
      </section>

      <section>
        <h2>Use of AI</h2>
        {AI_DISCLOSURE.map(t => <p key={t}>{t}</p>)}
      </section>

      <section>
        <h2>Code and data</h2>
        <p>The map’s code, data and processing scripts: <a href={REPO} target="_blank" rel="noreferrer">{REPO.replace('https://', '')}</a></p>
      </section>
    </div></div>
  );
}
