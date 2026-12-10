/** Map colour scales (React-free so tests can import them). Palette validated with the dataviz validator. */
export const LABEL_COLOR: Record<string, string> = { Evaporative: '#257de0', Dry: '#00b894', Hybrid: '#f47230', 'Not published': '#9c9c9c', 'US average': '#9c9c9c' };
export const STRESS_RAMP = ['#f7f1e7', '#efdfc4', '#e3c59b', '#d4a872', '#c08a4e', '#a06c34', '#7a4f22'];
/** Swatch 0 = exactly 0; swatches 1..6 = equal sixths of (0, 1]. */
export function stressColor(v: number | null | undefined): string {
  if (v == null) return '#e6e6e6';
  if (v <= 0) return STRESS_RAMP[0];
  return STRESS_RAMP[Math.min(STRESS_RAMP.length - 1, Math.ceil(v * (STRESS_RAMP.length - 1) - 1e-9))];
}
/**
 * Share-of-flow layer: a violet ramp, so it never reads as the tan-brown stress scale (a different measure).
 * One hue, light to dark, starting from the reference palette's violet; not used by any dot color. Design choice, not data.
 */
export const SITING_RAMP = ['#f3f0fd', '#ddd5f8', '#c0b2f1', '#a08ce8', '#7f66dc', '#6046c4', '#43309a'];
/** Siting layer: peak share of flow, log-spaced bins (% of typical monthly flow). */
export const SITING_BINS = [0.01, 0.03, 0.1, 0.3, 1, 3];
export function sitingColor(v: number | undefined): string {
  if (v == null) return '#e6e6e6';
  let i = 0; while (i < SITING_BINS.length && v >= SITING_BINS[i]) i++;
  return SITING_RAMP[i];
}
/**
 * Site dot radius from on-site water (gallons per year). Design choice, not data: circle AREA is proportional to
 * water (radius 10 px at 1 million gal/day), on one fixed scale for every scenario so switching scenarios shows the
 * change. Dots never shrink below 3 px, so the smallest sites stay clickable.
 */
export const PX_AT_1_MGD = 10;
export const MIN_DOT_PX = 3;
export const waterRadius = (galPerYear: number) => Math.max(MIN_DOT_PX, PX_AT_1_MGD * Math.sqrt(Math.max(0, galPerYear) / 365 / 1e6));
