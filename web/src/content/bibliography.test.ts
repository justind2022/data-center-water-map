import { describe, expect, it } from 'vitest';
import { ALL_SOURCES, SOURCE_BY_ID } from '../model/methodsFilter';
import { BIBLIOGRAPHY } from './bibliography';

describe('annotated bibliography', () => {
  it('covers at least 15% of the sources, each listed in Sources and used once', () => {
    const ids = BIBLIOGRAPHY.map(b => b.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(SOURCE_BY_ID.has(id), id).toBe(true);
    expect(BIBLIOGRAPHY.length / ALL_SOURCES.length).toBeGreaterThanOrEqual(0.15);
  });
  it('is in alphabetical order', () => {
    const refs = BIBLIOGRAPHY.map(b => b.ref); expect([...refs].sort((a, b) => a.localeCompare(b))).toEqual(refs);
  });
});
