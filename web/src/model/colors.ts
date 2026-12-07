/** Map colour scales (React-free so tests can import them). Palette validated with the dataviz validator. */
export const LABEL_COLOR: Record<string, string> = { Evaporative: '#257de0', Dry: '#00b894', Hybrid: '#f47230', 'Not published': '#9c9c9c' };
export const STRESS_RAMP = ['#f7f1e7', '#efdfc4', '#e3c59b', '#d4a872', '#c08a4e', '#a06c34', '#7a4f22'];
/** Swatch 0 = exactly 0; swatches 1..6 = equal sixths of (0, 1]. */
export function stressColor(v: number | null | undefined): string {
  if (v == null) return '#e6e6e6';
  if (v <= 0) return STRESS_RAMP[0];
  return STRESS_RAMP[Math.min(STRESS_RAMP.length - 1, Math.ceil(v * (STRESS_RAMP.length - 1) - 1e-9))];
}
/** Siting layer: peak share of flow, log-spaced bins (% of typical monthly flow). */
export const SITING_BINS = [0.01, 0.03, 0.1, 0.3, 1, 3];
export function sitingColor(v: number | undefined): string {
  if (v == null) return '#e6e6e6';
  let i = 0; while (i < SITING_BINS.length && v >= SITING_BINS[i]) i++;
  return STRESS_RAMP[i];
}
export const markerRadius = (mw: number) => Math.max(4, 2 + 0.55 * Math.sqrt(mw));
