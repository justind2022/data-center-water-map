import type { ReactNode } from 'react';
import type { Constants } from '../data/types';
import { How } from './Info';

/** One set of definitions, shown in the legend, beside the simulate buttons and on each site's cooling label. */
const DEF: Record<string, ReactNode> = {
  Evaporative: <><b>Evaporative:</b> cooling towers carry heat away by evaporating water, which uses that water up.</>,
  Dry: <><b>Dry:</b> equipment like air-cooled chillers and dry coolers releases heat to the outside air, using little water. We also count Amazon’s sites here: they use outside air most of the time and water on the hottest days.</>,
  Hybrid: <><b>Hybrid:</b> a mix of evaporative and dry or closed-loop cooling.</>,
  'US average': <><b>US average:</b> not a cooling type. It’s the average water rate LBNL estimates across all US data centers.</>,
  'Not published': <><b>Not published:</b> the operator hasn’t said how this site will be cooled.</>,
};

export default function CoolingTypes({ types, constants: c }: { types: string[]; constants: Constants }) {
  return (
    <>
      {types.map(t => <div className="def" key={t}>{DEF[t]}</div>)}
      <How label="How much it matters">EPRI (2025) gives two examples of similar-sized (150 MW) data centers. The one with water-cooled chillers uses {c.wue_high_l_per_kwh} L of water per kWh of IT electricity (its WUE), about {Math.round(c.wue_high_l_per_kwh / c.wue_low_l_per_kwh)} times the {c.wue_low_l_per_kwh} of the one with liquid cooling and dry coolers. We use these rates for evaporative and dry.{types.includes('US average') && <> The US average is {c.wue_typical_l_per_kwh} (LBNL 2024).</>}</How>
    </>
  );
}
