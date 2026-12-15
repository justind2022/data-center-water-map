/**
 * SHOW_FINDINGS hides the Findings page: its nav tab, its route (?view=findings opens the map instead) and the
 * "planned growth is on the Findings page" hints. Findings.tsx, its figures and its tests are untouched and still
 * compile and run. To bring the page back, set this to true.
 */
export const SHOW_FINDINGS = false;

/**
 * SHOW_CASE_STUDIES: while false, the Case studies page shows only each study's title with a "coming soon" note.
 * The intro lines, tables and sources in Cases.tsx are kept; set this to true to show them again.
 */
export const SHOW_CASE_STUDIES: boolean = false;

/**
 * SHOW_LIMITATIONS: while false, the Limitations section on Methods and sources is hidden (its nav entry and the link to it
 * from The calculation too). The text is kept in MethodsNotes.tsx; set this to true to show it again.
 */
export const SHOW_LIMITATIONS: boolean = false;
