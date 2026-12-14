import { PROJECT_GOALS } from '../content/text';

/** First tab: what the project is for. Goals are team text (src/content/text.ts); an empty one shows as a placeholder. */
export default function Overview() {
  return (
    <div className="page"><div className="inner" style={{ maxWidth: 860 }}>
      <h1>Overview</h1>
      <h2 style={{ marginTop: 20 }}>Project goals</h2>
      {PROJECT_GOALS.map((g, i) => <div className="figure" key={i}><h3>{g.title || `Goal ${i + 1}`}</h3>{g.text ? <p>{g.text}</p> : <p className="muted">Coming soon.</p>}</div>)}
    </div></div>
  );
}
