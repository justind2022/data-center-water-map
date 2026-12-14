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
/** Methods and sources tab, above the calculation. */
export const METHODS_SUMMARY = '';
/** Methods and sources tab, Verification section: how the team checked the numbers. */
export const VERIFICATION_NOTE = '';
/** One line beside the collapsed Sources heading: what was checked, in short. */
export const VERIFICATION_SUMMARY = '';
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
