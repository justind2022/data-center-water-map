/** HTML of the map's hover boxes: title, quiet second line, label/value rows, optional footer. */
export interface TipRow { label: string; value: string; color?: string } // color: the swatch this value has on the map
export function tipHtml({ title, dot, sub, rows, foot }: { title: string; dot?: string; sub?: string; rows: TipRow[]; foot?: string }): string {
  const swatch = (c?: string) => (c ? `<i style="background:${c}"></i>` : '');
  return `<div class="tip"><div class="tip-title">${swatch(dot)}${title}</div>${sub ? `<div class="tip-sub">${sub}</div>` : ''}`
    + `<dl>${rows.map(r => `<dt>${r.label}</dt><dd>${swatch(r.color)}${r.value}</dd>`).join('')}</dl>${foot ? `<div class="tip-foot">${foot}</div>` : ''}</div>`;
}
