import type { Monthly } from '../data/types';
import { MONTHS, peak } from '../model/water';
import { pct } from './format';

/** Peak share of flow and its month, as shown. A site that uses no water has no peak month: "–" for the share, no month. */
export function peakText(shares: Monthly): { share: string; month: string } {
  const { value, month } = peak(shares);
  if (value < 0) return { share: 'n/a', month: '' }; // no streamflow data
  if (value === 0) return { share: '–', month: '' };
  return { share: pct(value), month: MONTHS[month] };
}
