import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { fixName } from './names';

const props = (f: string) => JSON.parse(readFileSync(`../data/processed/${f}`, 'utf8')).features.map((x: { properties: Record<string, string> }) => x.properties);

describe('spelling of names on screen', () => {
  it('fixes the known typos', () => {
    expect(fixName('Antelope Creek-Prarie Dog Town Fork Red River')).toBe('Antelope Creek-Prairie Dog Town Fork Red River');
    expect(fixName('Brush Creek- Kootenai River')).toBe('Brush Creek-Kootenai River');
    expect(fixName('Coreweave Helios')).toBe('CoreWeave Helios');
  });
  it('changes only the names it is meant to', () => {
    const changed = props('watersheds.geojson').map((p: Record<string, string>) => p.outlet_name).filter((n: string) => fixName(n) !== n.trim());
    expect(changed).toHaveLength(7);
    expect(props('data_centers.geojson').map((p: Record<string, string>) => p.name).filter((n: string) => fixName(n) !== n)).toEqual(['Coreweave Helios']);
  });
});
