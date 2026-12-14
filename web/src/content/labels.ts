/** One name for the share measure everywhere, so it always says it covers direct water use only. */
export const SHARE_LABEL = 'Direct water use, % of typical flow';
/** Where space is tight: buttons, table headers, the two-column panel figures. */
export const SHARE_LABEL_SHORT = 'Direct % of flow';
/** Shown in the map legend and under the site panel's share chart. `times` = indirectTimesDirect(ds). */
export const directOnlyNote = (times: number) =>
  `Counts only direct water use, at the site itself. Across all sites, power plants use about ${times.toFixed(1)} times as much, and they can be in other watersheds, so that water isn’t compared with this watershed’s flow.`;
