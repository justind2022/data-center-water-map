/**
 * TEAM-WRITTEN TEXT. Course policy: narrative text is written by the team, not by AI.
 * Empty strings render a visible "to write" placeholder in the UI. Fill these in before recording.
 */
/** Case studies tab: page heading, then each case's title and paragraphs, shown exactly as written here. */
export const CASES_HEADING = 'Case Studies';
export const CASE_TEXT: Record<'newAlbany' | 'memphis' | 'goodyear', { title: string; paragraphs: string[] }> = {
  newAlbany: {
    title: 'Case A. Google Campus at New Albany, Ohio',
    paragraphs: [
      'This multi data center hub located in New Albany, Ohio is operated at a rate of 3.4 liters of water per kilowatt-hour, which is the highest in the map. Google announced the construction of this data center in early 2019, initially reporting a $600 million investment plan in the facility. The operation started in 2021, and following billions of dollars of investment then onward.',
      'Google reports 835.7 million gallons used by the facility in 2025, which is approximately 2.29 million gallons a day - equivalent to what 28,000 people use in their households. A very interesting thing to note is that the use of water has increased over six times (from 127.1 million) in just two years. The cause of this is predicted to be the construction of the new AI building added to the data center campus in 2023. However, this is still only 0.38% of the Upper Scioto watershed’s August flow, and the stress index is kept safely under 0.05.',
      'Google is also putting a lot of effort into water stewardship commitments to local communities. They invest in replenishment projects as well as modernization for water and wastewater infrastructure projects for the local community. They even announced that they plan to replenish more water than what they consume by 2030.',
      'On the more technical side, they claim to use a data-driven framework to assess local watersheds for new data centers before they build, and only consider water cooling if local resources are healthy and resilient. When that is not the case they use air-cooled solutions instead.',
    ],
  },
  memphis: {
    title: 'Case B. Colossus 1 & 2 at Memphis, Tennessee',
    paragraphs: [
      'Colossus is a supercomputer data center campus built by xAI, which is part of SpaceX now. The two data centers located in Memphis is unique that two buildings use different designs of cooling system which leads to Colossus I using about 825,000 gallons a day while Colossus II uses a closed-loop cooling system only using domestic water. Closed-loop here means the water is sealed inside pipes and reused while heat is released outside by air, thus using no external water for direct cooling operations.',
      'The problem of this site is that the water around the campus is a relatively small source called Horn Lake-Nonconnah. Thus, Colossus I’s usage consumes around 0.83% of the flow which is the second highest of all the data centers in our map.',
      'Another notable thing is that Colossus II actually uses 5.3 million gallons of water a day through the power plants that supply electricity to the facility, which is almost 4 times that of Colossus I. This shows that power consumption is actually a much higher consumption of water compared to direct cooling.',
      'The site also had a lot of controversy. One is the fact that the cooling water is using drinking water, and while the company said that it would switch to utilizing recycled wastewater, the project got postponed due to other more immediate projects. The company was criticized by the director of “Protect Our Aquifer group” for this decision.',
    ],
  },
  goodyear: {
    title: 'Case C. Microsoft Facility at Goodyear, Arizona',
    paragraphs: [
      'This Microsoft data center uses water cooling for 3 out of 4 of its facilities. They use around 0.58 million gallons a day, which is a quarter of the Google’s New Albany campus, but the real problem is that it consumes 1.6% of the entire June flow of the Agua Fria watershed which is the highest rate of all the facilities in the map. With the stress index at maximum from April to October from cooling, and in addition to that the power plants that power these buildings use 1.8 million gallons a day.',
      'The community responded to this issue on March 2023. Goodyear City Council made a unanimous call that would allow the facilities to keep the water cooling but the two additional ones that are planned would be required to be cooled by air, and on top of that Microsoft had to pay $36 million to support the expansion of the city’s wastewater processing facility.',
    ],
  },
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
    'This visualization estimates the direct (used for the on-site cooling of servers) and indirect (used by power plants to generate the data center’s electricity) water use for 61 operating AI data centers and compares the direct water to their watershed’s typical monthly flow. The watershed is defined using HUC‑8, which is a subbasin.',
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
/** About tab, Use of AI section: one string per paragraph. An empty list shows the "to write" placeholder. */
export const AI_DISCLOSURE: string[] = [
  'We used AI mainly for research of data sources in order to construct a comprehensive database to achieve the goal of the project. We verified every single source that the AI reported to make sure that it doesn’t include any fake or outdated data that could harm the quality of the information.',
  'We also used AI to assist with programming the website. However, we designed the data structure from organizing all the data we found to designing an object-oriented system to correctly represent the data in an interactive map system ourselves. We also found the tools for building the interactive map ourselves, and developed various different formulas for all the calculations to display accurate numeric information on the map. Finally, we went through multiple discussions and revisions to modify and confirm the details of the user interface. Only the technical implementation via programming was assisted by AI.',
];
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
