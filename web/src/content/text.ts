/**
 * TEAM-WRITTEN TEXT. Course policy: narrative text is written by the team, not by AI.
 * Empty strings render a visible "to write" placeholder in the UI. Fill these in before recording.
 */
export const CASE_TEXT: Record<'memphis' | 'westTexas' | 'nebraska', string> = {
  memphis: '',
  westTexas: '',
  nebraska: '',
};
/** Overview tab. Fill in each goal; add or remove entries freely. */
export const PROJECT_GOALS: { title: string; text: string }[] = [
  { title: '', text: '' },
  { title: '', text: '' },
  { title: '', text: '' },
];
/** Methods and sources tab, above the calculation (team-written). */
export const METHODS_SUMMARY: { paragraphs: string[]; lists: { title: string; items: string[] }[] } = {
  paragraphs: [
    'This visualization estimates the direct (used for the on-site cooling of servers) and indirect (used by power plants to generate the data center’s electricity) water use for 61 operating AI data centers and compares the direct water to their watershed’s typical monthly flow. The watershed is defined using HUC‑8 subbasins, which average about 700 square miles.',
    'The selected data centers are sourced from Epoch AI, which combines open-source intelligence with satellite imagery to identify and estimate data center capacity. To create the map, each site is geocoded and matched to the watershed and electricity grid region it sits in.',
    'Calculating direct water follows a 4-stage hierarchy: the operator’s own reported total water usage first, then a statement or projection of total water usage, then the operator’s provided water usage per kWh rate, then EPRI’s typical rate for the cooling type. This is then divided by the watershed’s median monthly streamflow (at the watershed’s outlet, 2010-2020) for the share of typical flow and added to the surface water supply and use index (a measurement of water stress), both derived from USGS’s National Water Availability Assessment.',
    'Indirect water is calculated using each electricity grid’s per-kWh water rates provided by Siddik et al. (2024)’s Water IMPACT dataset and a Power Usage Effectiveness average provided by LBNL.',
  ],
  lists: [
    {
      title: 'Assumptions',
      items: [
        '50% average utilization rate per data center',
        'Each site uses water at the same rate all year',
        'Evaporation from hydropower reservoirs is excluded from indirect water',
      ],
    },
    {
      title: 'Limitations',
      items: [
        'Coverage is of only the 61 larger US sites tracked by Epoch AI, not all US data centers',
        'Analysis is of exposure and not potential harm to local communities',
        'Operator statements are self-reported and assumed to be accurate',
        'Indirect water is not accounted for in water stress impact, as it can come from other watersheds',
      ],
    },
  ],
};
export const AI_DISCLOSURE = '';
export const CONTRIBUTIONS: { intro: string; people: { name: string; items: string[] }[] } | null = {
  intro: 'The contributions between Justin Dang and Joohyun Cha were approximately 50/50. The breakdown of work was as follows:',
  people: [
    {
      name: 'Justin Dang',
      items: [
        'Led project management and scope planning',
        'Sourced and chose the datasets, water reports, and fact sheets',
        'Defined the analysis methodology, constants, and formulas',
        'Programmed the data pipeline, transformation, and classification',
      ],
    },
    {
      name: 'Joohyun Cha',
      items: [
        'Programmed the interactive map web application',
        'Researched and wrote the case studies',
        'Created the project overview',
      ],
    },
  ],
};
export const TAKEAWAY = '';
