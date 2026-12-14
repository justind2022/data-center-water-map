/** "Shehabi, A., Smith, S. J., & … (2024). Title." -> "Shehabi et al. (2024). Title" */
export function shortCitation(c) {
  const m = c.match(/^(.*?) \((\d{4}|n\.d\.)[^)]*\)\.\s*(.*)$/); if (!m) return c;
  const [, who, year, rest] = m; const names = [...who.matchAll(/(?:^|, (?:& )?)([A-Z][^,.&]+), [A-Z]\./g)].map(x => x[1]);
  const author = !names.length ? who.replace(/\.$/, '') : names.length === 1 ? names[0] : names.length === 2 && !/et al/.test(who) ? `${names[0]} & ${names[1]}` : `${names[0]} et al.`;
  return `${author} (${year}). ${rest.split(/(?<![A-Z])\. |\? /)[0].replace(/ \[.*$/, '').replace(/ \(accessed.*$/, '').replace(/ \(Case No$/, '').replace(/\. Read [A-Z][a-z]+ \d{4}\.?$/, '').replace(/\.$/, '')}`;
}
