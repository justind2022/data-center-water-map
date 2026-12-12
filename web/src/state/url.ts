import { SHOW_FINDINGS } from '../config';
import { useCallback, useState } from 'react';
import type { Cooling } from '../model/water';

export type View = 'map' | 'findings' | 'cases' | 'about';
export type DropCool = 'dry' | 'avg' | 'evap';
export interface Drop { id: string; lat: number; lon: number; mw: number; cool: DropCool }
export interface AppState {
  view: View; month: number; cooling: Cooling;
  layer: 'sui' | 'impact' | 'grid'; site: string | null; drops: Drop[]; sel: string | null;
  label: 'all' | 'Evaporative' | 'Dry' | 'Hybrid'; verified: boolean;
  present: boolean; panel: boolean; play: boolean; dropMode: boolean; dropMw: number; dropCool: DropCool; fig: string | null;
}
export const DEFAULTS: AppState = {
  view: 'map', month: 7, cooling: 'default',
  layer: 'sui', site: null, drops: [], sel: null, label: 'all', verified: false,
  present: false, panel: true, play: false, dropMode: false, dropMw: 500, dropCool: 'evap', fig: null,
};

function parse(): AppState {
  const q = new URLSearchParams(window.location.search);
  const s: AppState = { ...DEFAULTS, drops: [] };
  const num = (k: string, d: number) => (q.has(k) && !isNaN(Number(q.get(k))) ? Number(q.get(k)) : d);
  const str = <T extends string>(k: string, d: T, ok: readonly T[]): T => (ok.includes(q.get(k) as T) ? (q.get(k) as T) : d);
  s.view = str('view', s.view, SHOW_FINDINGS ? ['map', 'findings', 'cases', 'about'] : ['map', 'cases', 'about']);
  s.month = Math.min(11, Math.max(0, num('month', s.month + 1) - 1));
  s.cooling = str('cooling', s.cooling, ['default', 'dry', 'avg', 'evap']); // the all-modeled view lives on Findings only
  s.layer = str('layer', s.layer, ['sui', 'impact', 'grid']); s.site = q.get('site');
  s.label = str('label', s.label, ['all', 'Evaporative', 'Dry', 'Hybrid']); s.verified = q.get('verified') === '1';
  s.present = q.get('present') === '1'; s.panel = q.get('panel') !== '0'; s.play = q.get('play') === '1';
  s.dropMw = num('dropMw', s.dropMw); s.dropCool = str('dropCool', s.dropCool, ['dry', 'avg', 'evap']);
  const d = q.get('drops');
  if (d) s.drops = d.split('|').map(t => { const [lat, lon, mw, cool] = t.split(':'); return { lat: +lat, lon: +lon, mw: +mw, cool: (['dry', 'avg', 'evap'].includes(cool) ? cool : 'evap') as DropCool }; })
    .filter(x => isFinite(x.lat) && isFinite(x.lon) && Math.abs(x.lat) <= 90 && Math.abs(x.lon) <= 180 && isFinite(x.mw) && x.mw > 0 && x.mw <= 5000)
    .map((x, i) => ({ id: `d${i}`, ...x }));
  s.sel = q.get('sel'); s.fig = q.get('fig');
  return s;
}
function serialize(s: AppState): string {
  const q = new URLSearchParams();
  const set = (k: string, v: unknown, d: unknown) => { if (v !== d && v != null && v !== '') q.set(k, String(v)); };
  set('view', s.view, DEFAULTS.view); set('month', s.month + 1, DEFAULTS.month + 1); set('cooling', s.cooling, DEFAULTS.cooling);

  set('layer', s.layer, DEFAULTS.layer); set('site', s.site, null); set('label', s.label, DEFAULTS.label); set('verified', s.verified ? '1' : '', '');
  set('present', s.present ? '1' : '', ''); set('panel', s.panel ? '' : '0', ''); set('dropMw', s.dropMw, DEFAULTS.dropMw); set('dropCool', s.dropCool, DEFAULTS.dropCool);
  set('sel', s.sel, null); set('fig', s.fig, null);
  if (s.drops.length) q.set('drops', s.drops.map(d => `${d.lat.toFixed(4)}:${d.lon.toFixed(4)}:${d.mw}:${d.cool}`).join('|'));
  const str = q.toString();
  return str ? `?${str}` : window.location.pathname;
}

export function useAppState(): [AppState, (p: Partial<AppState> | ((s: AppState) => Partial<AppState>)) => void] {
  const [state, setState] = useState<AppState>(() => parse());
  const update = useCallback((p: Partial<AppState> | ((s: AppState) => Partial<AppState>)) => {
    setState(prev => {
      const next = { ...prev, ...(typeof p === 'function' ? p(prev) : p) };
      window.history.replaceState(null, '', serialize(next));
      return next;
    });
  }, []);
  return [state, update];
}
