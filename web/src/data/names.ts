/**
 * Spelling fixes for names shown on screen. The data files keep the sources' own spelling; only the display changes.
 * Watersheds: typos in the USGS Watershed Boundary Dataset. Sites, owners and grids: Epoch AI and grid-data formatting.
 */
const FIXES: [RegExp, string][] = [
  [/\bBarzos\b/g, 'Brazos'],
  [/\bCeek\b/g, 'Creek'],
  [/\bCemetary\b/g, 'Cemetery'],
  [/\bDelware\b/g, 'Delaware'],
  [/\bPrarie\b/g, 'Prairie'],
  [/\bRidege\b/g, 'Ridge'],
  [/-\s+(?=Kootenai)/g, '-'],
  [/\bCoreweave\b/g, 'CoreWeave'],
  [/\bSoftbank\b/g, 'SoftBank'],
  [/^Southern Company Services, Inc\. - Trans$/g, 'Southern Company'],
];

export const fixName = (name: string) => FIXES.reduce((n, [bad, good]) => n.replace(bad, good), name).trim();
