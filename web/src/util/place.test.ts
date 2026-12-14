import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { cityState, ownerName } from './place';

const sites = JSON.parse(readFileSync('../data/processed/data_centers.geojson', 'utf8')).features.map((f: { properties: { id: string; address: string | null; mw_current: number } }) => f.properties);

describe('city and state in the site panel', () => {
  it('every operating site has one', () => {
    expect(sites.filter((p: { mw_current: number }) => p.mw_current > 0).filter((p: never) => !cityState(p)).map((p: { id: string }) => p.id)).toEqual([]);
  });
  it('drops the street, zip and country', () => {
    expect(cityState({ id: 'x', address: '5420 Tulane Rd, Memphis, TN 38109' })).toBe('Memphis, TN');
    expect(cityState({ id: 'x', address: '42575 Arcola Blvd, Sterling, VA 20166, USA' })).toBe('Sterling, VA');
  });
  it('turns Epoch’s confidence tags into words', () => {
    expect([ownerName('Google #confident'), ownerName('Meta #likely'), ownerName('Google #speculative'), ownerName(null)]).toEqual(['Google', 'Meta (likely)', 'Google (unconfirmed)', 'Owner not published']);
  });
});
