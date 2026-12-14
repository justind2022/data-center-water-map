import type { SiteProps } from '../data/types';

/** Operating sites whose Epoch address is missing, or doesn't end in "City, ST". From the site's name, address or geocoded town. */
const PLACE: Record<string, string> = {
  google_mesa: 'Mesa, AZ',
  google_kansas_city_east: 'Kansas City, MO',
  google_storey_county: 'Storey County, NV',
  aws_new_albany: 'New Albany, OH',
  stream_phoenix: 'Goodyear, AZ',
  amazon_madison_mega_site: 'Canton, MS',
  amazon_ridgeland: 'Ridgeland, MS',
  google_papillion: 'Papillion, NE',
  microsoft_nebius_new_jersey: 'Vineland, NJ',
  google_cedar_rapids: 'Cedar Rapids, IA',
};

/** "City, ST" for the panel header; the full address is listed under Evidence. Null when the address doesn't say. */
export function cityState(p: Pick<SiteProps, 'id' | 'address'>): string | null {
  if (PLACE[p.id]) return PLACE[p.id];
  const m = p.address?.match(/(?:^|,)\s*([A-Za-z][A-Za-z. ]*?),?\s+([A-Z]{2})\b(?=\s*,?\s*(?:\d{5}|$|,))/);
  return m ? `${m[1]}, ${m[2]}` : null;
}

/** Epoch tags owners with its confidence ("Meta #likely"). Say so in words when it isn't sure. */
export function ownerName(owner: string | null): string {
  if (!owner) return 'Owner not published';
  const [name, tag] = owner.split(/\s*#/);
  return tag === 'likely' ? `${name} (likely)` : tag === 'speculative' ? `${name} (unconfirmed)` : name;
}
