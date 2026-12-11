import type { GridMix as Mix, FuelMix } from '../data/types';
import { FUEL_COLOR, FUEL_LABEL } from '../model/colors';

/** Whole percent; small but real shares read "<1%". */
const share = (v: number) => (v <= 0 ? '0%' : v < 0.005 ? '<1%' : `${Math.round(v * 100)}%`);

/**
 * Where a grid's electricity comes from, and which of its fuels use the water: two stacked bars over a table that is
 * both legend and exact values. A property of the grid (2022), so it ignores the cooling and power scenarios.
 */
export default function GridMix({ grid, fuels, approximate }: { grid: FuelMix; fuels: Mix['fuel_groups']; approximate?: boolean }) {
  const bar = (label: string, values: number[]) => (
    <div className="mix-row">
      <span className="mix-label">{label}</span>
      <div className="mix-bar" role="img" aria-label={`${label}: ${fuels.map((f, i) => `${FUEL_LABEL[f]} ${share(values[i])}`).join(', ')}`}>
        {fuels.map((f, i) => values[i] > 0 && (
          <span key={f} title={`${FUEL_LABEL[f]}: ${share(values[i])}`} style={{ flexGrow: values[i], background: FUEL_COLOR[f], color: f === 'nuclear' || f === 'coal' || f === 'hydro' ? '#fff' : '#191919' }}>{values[i] >= 0.12 ? share(values[i]) : ''}</span>
        ))}
      </div>
    </div>
  );
  return (
    <div className="mix">
      <h3 style={{ marginTop: 10 }}>Power plants behind this grid</h3>
      {bar('Power', grid.power)}
      {bar('Water', grid.water)}
      <table className="mix-table">
        <thead><tr><th>Fuel</th><th>Power</th><th>Water</th></tr></thead>
        <tbody>{fuels.map((f, i) => <tr key={f}><td><i className="dot" style={{ background: FUEL_COLOR[f] }} />{FUEL_LABEL[f]}</td><td>{share(grid.power[i])}</td><td>{share(grid.water[i])}</td></tr>)}</tbody>
      </table>
      <div className="hint">{grid.name} grid{approximate ? ' (approximate grid region)' : ''}, 2022 · Water used at power plants: {grid.l_per_kwh.toFixed(2)} L/kWh · hydropower reservoirs not counted</div>
    </div>
  );
}
