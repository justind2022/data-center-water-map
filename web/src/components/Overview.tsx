import { OVERVIEW } from '../content/overview';

/** First tab: goals, why it matters and the team. All text is the team's own (src/content/overview.ts). The AI disclosure is on the About tab. */
export default function Overview() {
  const { goals, why, team } = OVERVIEW;
  return (
    <div className="page"><div className="inner overview" style={{ maxWidth: 860 }}>
      <h1>Overview</h1>

      <h2>{goals.heading}</h2>
      {goals.items.map(g => <div className="card goal" key={g.title}><h3>{g.title}</h3><p>{g.text}</p></div>)}

      <h2>{why.heading}</h2>
      {why.paragraphs.map(t => <p key={t}>{t}</p>)}

      <h2>{team.heading}</h2>
      <div className="team">{team.lines.map(t => <p key={t}>{t}</p>)}</div>
    </div></div>
  );
}
