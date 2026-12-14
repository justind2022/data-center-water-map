export const fmtNum = (v: number, digits = 0) => v.toLocaleString('en-US', { maximumFractionDigits: digits, minimumFractionDigits: digits });

/** Gallons per year -> million gallons per day, one decimal (two below 1). */
export function mgd(galPerYear: number): string {
  const v = galPerYear / 365 / 1e6;
  if (v === 0) return '0';
  if (v < 0.01) return '<0.01';
  return fmtNum(v, v < 1 ? 2 : 1);
}
/** One format for a total and its parts, so they visibly add up: two decimals when the total is under 10, else one. */
export function mgdParts(...parts: number[]): (galPerYear: number) => string {
  const total = parts.filter(isFinite).reduce((a, b) => a + b, 0) / 365 / 1e6; const digits = total < 10 ? 2 : 1;
  return g => { const v = g / 365 / 1e6; return v === 0 ? '0' : v < 0.01 ? '<0.01' : fmtNum(v, v < 1 ? 2 : digits); };
}
export function galYr(gal: number): string {
  if (gal >= 1e9) return `${fmtNum(gal / 1e9, 2)} billion gal/yr`;
  if (gal >= 1e6) return `${fmtNum(gal / 1e6, gal < 1e7 ? 1 : 0)} million gal/yr`;
  return `${fmtNum(gal)} gal/yr`;
}
export function galMonth(gal: number): string {
  if (gal >= 1e9) return `${fmtNum(gal / 1e9, 1)} billion gal`;
  if (gal >= 1e6) return `${fmtNum(gal / 1e6, 0)} million gal`;
  return `${fmtNum(gal)} gal`;
}
export function pct(v: number | null | undefined): string {
  if (v == null || v < 0) return 'n/a';
  if (v === 0) return '0%';
  if (v < 0.001) return '<0.001%';
  if (v < 0.01) return `${v.toFixed(3)}%`;
  if (v < 1) return `${v.toFixed(2)}%`;
  return `${v.toFixed(1)}%`;
}
/** 0.8 (%) -> "125", for "1 gallon out of every 125". Two significant digits. */
export function oneIn(pctValue: number): string {
  return fmtNum(+(100 / pctValue).toPrecision(2));
}
/** 799.9 (%) -> "8.0", for shares of 100% or more: "8.0 times the water that flows out". */
export const timesFlow = (pctValue: number) => fmtNum(pctValue / 100, 1);
export const mw = (v: number) => `${fmtNum(v)} MW`;
export const sui = (v: number | null | undefined) => (v == null || v < 0 ? 'n/a' : v.toFixed(2));
/**
 * Water used at home, 82 gal/person/day. Source: EPA WaterSense, "Statistics and facts"
 * (https://www.epa.gov/watersense/statistics-and-facts): "Each American uses an average of 82 gallons of water a day
 * at home", crediting USGS, Estimated Use of Water in the United States in 2015 (Dieter et al. 2018, Circular 1441).
 * Used only for the "about N people" comparison.
 */
export const GAL_PER_PERSON_DAY = 82;
export function people(galPerYear: number): string {
  const n = +(galPerYear / 365 / GAL_PER_PERSON_DAY).toPrecision(2); // a rough comparison, so two significant digits
  return n >= 1e6 ? `${fmtNum(n / 1e6, 1)} million people` : `${fmtNum(n)} people`;
}
