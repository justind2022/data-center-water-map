import type { GridMix as Mix, FuelMix } from '../data/types';
import { FUEL_LABEL } from '../model/colors';

/** Whole percent; small but real shares read "<1%". */
const share = (v: number) => (v <= 0 ? '0%' : v < 0.005 ? '<1%' : `${Math.round(v * 100)}%`);

/**
 * One row per power source: its share of the grid's electricity beside its share of the water the grid's plants use.
 * Both columns share one scale, so a longer water bar means a source uses more than its share of water.
 * A property of the grid (2022), so it ignores the cooling and power scenarios.
 */
export default function GridMix({ grid, fuels, approximate }: { grid: FuelMix; fuels: Mix['fuel_groups']; approximate?: boolean }) {
  const max = Math.max(...grid.power, ...grid.water);
  const cell = (v: number, kind: string) => (
    <td><div className="mix-cell"><span className="mix-track"><i className={kind} style={{ width: `${(100 * v) / max}%` }} /></span><span className="mix-pct">{share(v)}</span></div></td>
  );
  return (
    <div className="mix">
      <table className="mix-table">
        <thead><tr><th>Power source</th><th>Makes this much of the electricity</th><th>Uses this much of the water</th></tr></thead>
        <tbody>{fuels.map((f, i) => (grid.power[i] > 0 || grid.water[i] > 0) && (
          <tr key={f}><td>{FUEL_LABEL[f]}</td>{cell(grid.power[i], 'elec')}{cell(grid.water[i], 'water')}</tr>
        ))}</tbody>
      </table>
      <div className="fig-sub">{grid.name} grid{approximate ? ' (approximate region)' : ''}, 2022{grid.power[fuels.indexOf('hydro')] > 0 ? '. Hydro’s water leaves out reservoir evaporation.' : ''}</div>
    </div>
  );
}
