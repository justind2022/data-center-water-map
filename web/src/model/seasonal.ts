/**
 * Seasonal shape of cooling-water use. The shape only redistributes a site's evidenced ANNUAL
 * water across months; annual totals are unchanged.
 *
 * Evaporative (cooling tower): Li, Yang, Islam & Ren (2023), "Making AI Less Thirsty",
 *   arXiv:2304.03271. On-site WUE as a cubic in outdoor wet-bulb temperature (F), scaled by
 *   S/(S-1) for blowdown at S cycles of concentration, floored at 0.01 L/kWh.
 * Hybrid / outside-air with evaporative assist: water only in hot hours. Shape = small base +
 *   fraction of hours above the dry-bulb threshold (24 C), from ERA5 hourly data.
 * Dry / closed-loop: flat.
 */
export const CYCLES_OF_CONCENTRATION = 5;
export const HYBRID_BASE = 0.1;

export const LI_FLOOR = 0.01;
export function liWue(twbC: number, S = CYCLES_OF_CONCENTRATION, floor = LI_FLOOR): number {
  const t = twbC * 9 / 5 + 32;
  const v = (S / (S - 1)) * (6e-5 * t ** 3 - 0.01 * t ** 2 + 0.61 * t - 10.4);
  return Math.max(floor, v);
}

export type SeasonalKind = 'evap' | 'hybrid' | 'dry';

export function shapeFor(kind: SeasonalKind, clim: { twb: number[]; f_hot?: number[] } | null, floor = LI_FLOOR): number[] {
  if (!clim || kind === 'dry') return Array(12).fill(1);
  if (kind === 'evap') return clim.twb.map(t => liWue(t, CYCLES_OF_CONCENTRATION, floor));
  const fh = clim.f_hot ?? Array(12).fill(0);
  return fh.map(f => HYBRID_BASE + f);
}
