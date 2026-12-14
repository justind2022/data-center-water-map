/** Places on the map that "Show on map" can point to. Each is the data-hl attribute of one element. */
export const HL = {
  overviewTitle: 'overview-title', overviewWater: 'overview-water', overviewFlow: 'overview-flow', overviewIncluded: 'overview-included',
  controlsLayer: 'controls-layer', controlsSimulate: 'controls-simulate', controlsDrop: 'controls-drop',
  legendLayer: 'legend-layer', legendSites: 'legend-sites', mapCredits: 'map-credits',
  siteHead: 'site-head', siteWater: 'site-water', siteFlow: 'site-flow', siteStress: 'site-stress', siteGrid: 'site-grid', siteEvidence: 'site-evidence',
} as const;
