import type { ReactNode } from 'react';
import { FormulaLink } from '../state/nav';

/** One set of definitions, shown in the legend, beside the simulate buttons and on each site's cooling label. */
const DEF: Record<string, ReactNode> = {
  Evaporative: <><b>Evaporative:</b> cooling towers carry heat away by evaporating water, which uses that water up.</>,
  Dry: <><b>Dry:</b> equipment like air-cooled chillers and dry coolers releases heat to the outside air, using little water. We also count Amazon’s sites here: they use outside air most of the time and water on the hottest days.</>,
  Hybrid: <><b>Hybrid:</b> a mix of evaporative and dry or closed-loop cooling.</>,
  'US average': <><b>US average:</b> not a cooling type. It’s an estimate of the average water rate across all US data centers.</>,
  'Not published': <><b>Not published:</b> the operator hasn’t said how this site will be cooled.</>,
};

export default function CoolingTypes({ types }: { types: string[] }) {
  return (
    <>
      {types.map(t => <div className="def" key={t}>{DEF[t]}</div>)}
      <FormulaLink />
    </>
  );
}
