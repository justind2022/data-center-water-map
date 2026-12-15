/** APA annotated bibliography of a sample of the sources (team-written). *Asterisks* mark italics. Each link comes from the Sources list by id. */
export const BIBLIOGRAPHY: { id: string; ref: string; note: string }[] = [
  {
    id: 'aws-2026-ohio',
    ref: 'Amazon Web Services. (2026). *Sustainability fact sheet: Ohio* [Fact sheet].',
    note: 'This Amazon Sustainability Fact Sheet is used for the claim that the AWS Ohio data center has a Water Usage Effectiveness (WUE) of 0.06 L/kWh. It has been verified to show this fact and is highly credible, as it is a disclosure by Amazon itself.',
  },
  {
    id: 'epoch-data',
    ref: 'Epoch AI. (2026). *AI data centers* [Data set]. Retrieved December 4, 2026, from',
    note: 'This dataset by Epoch AI is the foundation of the map, as it is used to determine the included data centers, their IT power, cooling equipment, and operators. It has been verified to communicate this information and is highly credible, as it is compiled by a nonprofit research institute that is commonly cited in academic and industry reports about artificial intelligence.',
  },
  {
    id: 'google-2026',
    ref: 'Google. (2026). *2026 environmental report*.',
    note: 'This Google environmental report underpins the water usage figures for all Google data centers across the map. It has been verified to provide Google’s reported water use for 15 of the 17 Google sites on the map. Nine are verified, and the other eight use a pooled evaporative rate because their figures include older, non-AI buildings or are not reported. It is highly credible, as it provides precise withdrawal, discharge, and consumption measurements disclosed by Google itself.',
  },
  {
    id: 'hifld-grids',
    ref: 'Homeland Infrastructure Foundation-Level Data. (n.d.). *Control areas* [Data set]. ArcGIS. Retrieved December 14, 2026, from',
    note: 'This ArcGIS dataset is relied on for the grid boundaries behind the map’s indirect water usage. It has been validated to provide this information on control areas. It is highly credible, as it is a public copy of data from the Department of Homeland Security’s Homeland Infrastructure Foundation-Level Data (HIFLD), a government program.',
  },
  {
    id: 'jean-2026',
    ref: 'Jean, R. (2026, May 8). As data centers boom, Wyomingites want to know where the water’s coming from. *Cowboy State Daily*.',
    note: 'This newspaper article from the Cowboy State Daily is used for the claim that the Meta Cheyenne Data Center uses closed-loop cooling. It has been verified to communicate this through the form of a quote from the Cheyenne mayor stating that newly built data centers must use closed-loop cooling. As a local newspaper, this source is only somewhat credible. However, it has also been cross-referenced and validated with another source, Meta’s own fact sheet on the Cheyenne Data Center, making this claim highly credible.',
  },
  {
    id: 'kaeding-2025',
    ref: 'Kaeding, D. (2025, September 17). *Microsoft data centers will use up to 8.4M gallons of water each year, records show*. WPR.',
    note: 'This Wisconsin Public Radio news article is used to claim that the Microsoft Fairwater Wisconsin data center is projected to use 2.8 million gallons per year and utilizes closed-loop cooling. The article supports this claim with City of Racine data and quotes from a Microsoft spokesperson, making it somewhat credible due to its position as a local public radio station.',
  },
  {
    id: 'meta-cheyenne',
    ref: 'Meta. (2026, September). *Meta’s Cheyenne data center* [Fact sheet].',
    note: 'This fact sheet published by Meta is used for the claim that the Meta Cheyenne Data Center uses closed-loop cooling and zero operational water. It has been verified to communicate this fact and is highly credible due to being a disclosure by Meta itself. In addition, it has been cross-referenced and verified with another source from Cowboy State Daily, a local newspaper.',
  },
  {
    id: 'usgs-water-budget',
    ref: 'Miller, O. L., Martinez, A. J., Cashman, M. J., Powlen, K. A., Padilla, J. A., & Stets, E. G. (2024). *Water budget results for a water availability assessment across the conterminous United States for water years 2010–2020* [Data set]. U.S. Geological Survey.',
    note: 'This dataset underpins the map’s calculations for streamflow and the water stress index. It has been verified to contain monthly data for around 80,000 HUC-12 watersheds on total water availability, streamflow, total water consumption, and the surface water supply and use index for the lower 48 states. This is a highly credible dataset built by the US Geological Survey.',
  },
  {
    id: 'lbnl-2024',
    ref: 'Shehabi, A., Smith, S. J., Hubbard, A., Newkirk, A., Lei, N., Siddik, M. A. B., Holecek, B., Koomey, J., Masanet, E., & Sartor, D. (2024). *2024 United States data center energy usage report* (Report No. LBNL-2001637). Lawrence Berkeley National Laboratory.',
    note: 'This report on data center energy and water use is used for its estimate of 50% data center utilization, 1.4 Power Usage Effectiveness (PUE), and 0.36 L/kWh Water Usage Effectiveness (WUE). It has been verified to provide these estimates and is a highly cited and credible report, made by leading data center energy researchers from the Berkeley Lab’s Center of Expertise in Data Centers, in response to a mandate from Congress’s Energy Act of 2020, with funding from the Department of Energy’s Industrial Efficiency and Decarbonization Office.',
  },
  {
    id: 'siddik-2024-data',
    ref: 'Siddik, M. A. B., Shehabi, A., Rao, P., & Marston, L. T. (2024). *Water IMPACT data, 2018–2022* [Data set]. HydroShare.',
    note: 'This dataset by Siddik et al. is the foundation of the map’s indirect water usage calculations. It has been verified to provide the water consumption and withdrawal intensity (L/kWh) and electricity mix from 2018 to 2022 for each balancing authority. It is highly credible, as it accompanies a peer-reviewed paper in Water Resources Research that is cited by LBNL’s report for Congress.',
  },
  {
    id: 'epa-2026',
    ref: 'U.S. Environmental Protection Agency. (2026, March 11). *Statistics and facts*. WaterSense.',
    note: 'This webpage on water statistics is used for its estimate of the average American’s 82-gallon water usage per day. It has been verified to provide this estimate and is highly credible, as it is provided by the Environmental Protection Agency (EPA), a United States government agency.',
  },
];
