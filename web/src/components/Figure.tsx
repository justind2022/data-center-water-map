import { useRef, type ReactNode } from 'react';
import { toPng } from 'html-to-image';

export async function exportPng(el: HTMLElement, name: string) {
  const url = await toPng(el, { pixelRatio: 2, backgroundColor: '#ffffff' });
  const a = document.createElement('a'); a.href = url; a.download = name; a.click();
}
export function downloadText(name: string, text: string, type = 'text/csv') {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click();
}

export default function Figure({ id, title, source, children, extra }: { id: string; title: string; source: string; children: ReactNode; extra?: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  return (
    <div className="figure" ref={ref} id={id}>
      <div className="head"><h3>{title}</h3>{extra}<button className="small secondary" onClick={() => ref.current && exportPng(ref.current, `${id}.png`)}>Export PNG</button></div>
      {children}
      <div className="cap">Source: {source}</div>
    </div>
  );
}
