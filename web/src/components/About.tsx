import { AI_DISCLOSURE, CONTRIBUTIONS } from '../content/text';

/** Team contributions, the code and data, and the AI disclosure. Methods, constants and sources are on the Methods and sources page. */
export default function About() {
  return (
    <div className="page"><div className="inner" style={{ maxWidth: 860 }}>
      <h1>About</h1>

      <h2 style={{ marginTop: 24 }}>Team contributions</h2>
      {CONTRIBUTIONS ? <>
        <p>{CONTRIBUTIONS.intro}</p>
        <div className="people">
          {CONTRIBUTIONS.people.map(p => (
            <div className="card" key={p.name}><h3>{p.name}</h3><ul>{p.items.map(i => <li key={i}>{i}</li>)}</ul></div>
          ))}
        </div>
      </> : <div className="todo">Team contributions to be written (src/content/text.ts → CONTRIBUTIONS).</div>}

      <h2 style={{ marginTop: 24 }}>Code and data</h2>
      <p>The map’s code, data and processing scripts: <a href="https://github.com/justind2022/data-center-water-map" target="_blank" rel="noreferrer">github.com/justind2022/data-center-water-map</a></p>

      <h2 style={{ marginTop: 24 }}>Use of AI</h2>
      {AI_DISCLOSURE.length ? AI_DISCLOSURE.map(t => <p key={t}>{t}</p>) : <div className="todo">Team disclosure statement to be written (src/content/text.ts → AI_DISCLOSURE). Must state that the web tool’s code was written with AI coding assistance (Claude) under the team’s direction and review, with the professor’s approval; that data selection, methods, assumptions, analysis choices, narration and on-screen text are the team’s own.</div>}
    </div></div>
  );
}
