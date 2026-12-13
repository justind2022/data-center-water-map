import { useEffect, useMemo, useRef } from 'react';
import { MapContainer, TileLayer, ZoomControl, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { Dataset, Monthly, Site, WatershedFeature } from '../data/types';
import type { AppState, Drop } from '../state/url';
import type { WaterResult } from '../model/water';
import type { WatershedImpact } from '../model/analysis';
import { MONTHS, peak, shownCooling, dotWaterGalYr } from '../model/water';
import { galMonth, pct, sui as fsui, fmtNum, mgd } from '../util/format';

import { LABEL_COLOR, gridColor, stressColor, sitingColor, waterRadius } from '../model/colors';

interface Props {
  ds: Dataset; state: AppState; results: Map<string, WaterResult>; shown: Set<string>;
  impact: Map<string, WatershedImpact> | null; preview: Map<string, Monthly> | null; dropResults: Map<string, { ws: string | null; r: WaterResult }>;
  onSelectSite: (id: string | null) => void; onDrop: (lat: number, lon: number) => void;
  onMoveDrop: (id: string, lat: number, lon: number) => void; onSelectDrop: (id: string | null) => void;
  focus?: { lat: number; lon: number; k: number } | null;
}

/** Lower 48 (display extent only). */
const US_BOUNDS: L.LatLngBoundsExpression = [[24.4, -124.9], [49.5, -66.9]];

export default function MapView(props: Props) {
  return (
    <MapContainer center={[38.3, -96.5]} zoom={4.5} zoomSnap={0.25} minZoom={3} maxZoom={12} preferCanvas style={{ height: '100%' }} attributionControl zoomControl={false}>
      <FitUS />
      <ZoomControl position="bottomright" />
      <TileLayer url="https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}" attribution='Basemap: Tiles &copy; Esri, HERE, Garmin, &copy; OpenStreetMap contributors' maxNativeZoom={16} />
      <Watersheds {...props} />
      <TileLayer url="https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Reference/MapServer/tile/{z}/{y}/{x}" pane="shadowPane" maxNativeZoom={16} />
      <SiteMarkers {...props} />
      <DropMarkers {...props} />
      <Focus focus={props.focus} />
    </MapContainer>
  );
}

/** Show the whole lower 48 at any map size, refitting on resize until the user zooms or drags. */
function FitUS() {
  const map = useMap();
  useEffect(() => {
    let fitting = false, moved = false;
    const onMove = () => { if (!fitting) moved = true; };
    const fit = () => {
      fitting = true;
      map.invalidateSize({ animate: false });
      if (!moved) {
        // Keep the country clear of whatever floats over the map (controls, totals, legend, credit line).
        const el = map.getContainer(), box = el.getBoundingClientRect();
        const floating = (sel: string) => { const o = el.closest('.map-view')?.querySelector(sel); return o && getComputedStyle(o).position === 'absolute' ? o.getBoundingClientRect() : null; };
        const left = floating('.controls'), right = floating('.panel'), bottom = floating('.legend');
        const credit = map.attributionControl?.getContainer()?.offsetHeight ?? 0;
        map.fitBounds(US_BOUNDS, { animate: false,
          paddingTopLeft: [6 + (left ? left.right - box.left : 0), 6],
          paddingBottomRight: [6 + (right ? box.right - right.left : 0), 6 + (bottom ? box.bottom - bottom.top : credit)] });
      }
      fitting = false;
    };
    map.on('zoomstart dragstart', onMove);
    fit();
    const ro = new ResizeObserver(fit); ro.observe(map.getContainer());
    return () => { ro.disconnect(); map.off('zoomstart dragstart', onMove); };
  }, [map]);
  return null;
}

function Watersheds({ ds, state, impact, preview, onDrop }: Props) {
  const map = useMap();
  const layerRef = useRef<L.GeoJSON | null>(null);
  const stRef = useRef({ month: state.month, layer: state.layer, impact, preview, dropMode: state.dropMode, dropMw: state.dropMw, dropCool: state.dropCool });
  const onDropRef = useRef(onDrop);
  useEffect(() => { stRef.current = { month: state.month, layer: state.layer, impact, preview, dropMode: state.dropMode, dropMw: state.dropMw, dropCool: state.dropCool }; onDropRef.current = onDrop; });

  const style = useMemo(() => (f?: GeoJSON.Feature) => {
    const p = (f as WatershedFeature).properties; const s = stRef.current;
    if (s.preview) { // placing a site: every watershed by the share of flow that site would take this month
      const v = s.preview.get(p.huc8)?.[s.month];
      return { color: '#ffffff', weight: 0.6, fillColor: v == null ? '#e6e6e6' : sitingColor(v), fillOpacity: 0.85, opacity: 0.9 };
    }
    if (s.layer === 'impact') {
      const v = s.impact?.get(p.huc8)?.pct[s.month];
      // watersheds with no data center stay nearly blank, so the few that have one stand out
      return v == null ? { color: '#ffffff', weight: 0.6, fillColor: '#ffffff', fillOpacity: 0.35, opacity: 0.9 } : { color: '#ffffff', weight: 0.6, fillColor: sitingColor(v), fillOpacity: 0.85, opacity: 0.9 };
    }
    if (s.layer === 'grid') return { color: '#ffffff', weight: 0.6, fillColor: gridColor(p.ba_factor_l_per_kwh), fillOpacity: 0.85, opacity: 0.9 };
    return { color: '#ffffff', weight: 0.6, fillColor: stressColor(p.sui[s.month]), fillOpacity: 0.78, opacity: 0.9 };
  }, []);

  useEffect(() => {
    const gj = L.geoJSON(ds.watersheds as GeoJSON.FeatureCollection, {
      style, pane: 'overlayPane',
      attribution: 'Data: Epoch AI (CC BY 4.0) · USGS NWAA water years 2010–2020 · USGS WBD · EPRI 2025 · LBNL 2024 · operator reports',
      onEachFeature: (f, layer) => {
        const p = (f as WatershedFeature).properties;
        layer.on({
          mouseover: e => { const l = e.target as L.Path; l.setStyle({ weight: 2, color: '#191919' });
            const s = stRef.current; const m = s.month;
            const im = s.impact?.get(p.huc8);
            const pv = s.preview?.get(p.huc8)?.[m];
            const extra = s.preview ? `<br>A ${fmtNum(s.dropMw)} MW ${s.dropCool === 'evap' ? 'evaporative' : s.dropCool === 'dry' ? 'dry-cooled' : 'US-average'} site here would use <b>${pct(pv)}</b> of typical ${MONTHS[m]} flow` : s.layer === 'grid' ? `<br>Grid: <b>${p.ba_name}</b><br>Indirect water (power plants): <b>${p.ba_factor_l_per_kwh.toFixed(2)} L/kWh</b>` : s.layer !== 'impact' ? '' : im ? `<br>Data centers here (${im.n}) use <b>${pct(im.pct[m])}</b> of typical ${MONTHS[m]} flow` : '<br>No data center shown in this watershed';
            l.bindTooltip(`<b>${p.outlet_name}</b> <span style="color:#666">HUC8 ${p.huc8}</span><br>${MONTHS[m]} stress index: <b>${fsui(p.sui[m])}</b><br>Typical ${MONTHS[m]} flow: ${p.median_flow_gal[m] ? galMonth(p.median_flow_gal[m] as number) : 'n/a'}<br>Upstream area: ${fmtNum(p.upstream_km2)} km²${extra}`, { sticky: true, className: 'ws' }).openTooltip(); },
          mouseout: e => { const l = e.target as L.Path; l.setStyle({ weight: 0.6, color: '#ffffff' }); l.closeTooltip(); },
        });
      },
    }).addTo(map);
    layerRef.current = gj;
    return () => { gj.remove(); };
  }, [map, ds, style]);

  useEffect(() => { layerRef.current?.setStyle(style); }, [state.month, state.layer, impact, preview, style]);
  useEffect(() => {
    const onClick = (e: L.LeafletMouseEvent) => { if (stRef.current.dropMode) onDropRef.current(e.latlng.lat, e.latlng.lng); };
    map.on('click', onClick);
    return () => { map.off('click', onClick); };
  }, [map]);
  useEffect(() => { map.getContainer().style.cursor = state.dropMode ? 'crosshair' : ''; }, [map, state.dropMode]);
  return null;
}

function SiteMarkers({ ds, state, results, shown, onSelectSite }: Props) {
  const map = useMap();
  const groupRef = useRef<L.LayerGroup | null>(null);
  const cb = useRef(onSelectSite); const dropRef = useRef(state.dropMode);
  useEffect(() => { cb.current = onSelectSite; dropRef.current = state.dropMode; });
  useEffect(() => {
    const g = L.layerGroup().addTo(map); groupRef.current = g;
    return () => { g.remove(); };
  }, [map]);
  useEffect(() => {
    const g = groupRef.current; if (!g) return; g.clearLayers();
    const water = new Map(ds.sites.map(s => [s.p.id, dotWaterGalYr(s, results.get(s.p.id)!, ds.constants)]));
    const sorted = [...ds.sites].sort((a, b) => water.get(b.p.id)! - water.get(a.p.id)!); // big dots first, small ones on top
    for (const s of sorted) {
      if (!shown.has(s.p.id)) continue;
      const r = results.get(s.p.id)!; const operating = r.mw > 0;
      const cool = shownCooling(s, state.cooling);
      const sel = state.site === s.p.id;
      const m = L.circleMarker([s.lat, s.lon], {
        radius: waterRadius(water.get(s.p.id)!), fillColor: LABEL_COLOR[cool], fillOpacity: operating ? 0.8 : 0.12,
        color: sel || r.basis === 'reported' ? '#191919' : '#ffffff', weight: sel ? 3 : r.basis === 'reported' ? 2 : 1.5, // dark ring = operator-reported water in this view
        dashArray: operating ? undefined : '3 3',
      });
      const pk = peak(r.pct);
      const w = operating ? `${mgd(r.directGalYr)} million gal/day` : `${mgd(water.get(s.p.id)!)} million gal/day when built`;
      m.bindTooltip(`<b>${s.p.name}</b><br>${operating ? fmtNum(r.mw) + ' MW' : 'planned ' + fmtNum(s.p.mw_planned) + ' MW'} · ${cool}${s.p.verified && r.basis === 'reported' ? ' · verified' : ''}<br>On-site water: ${w}<br>Peak share of typical flow: ${pk.value >= 0 ? pct(pk.value) + ' (' + MONTHS[pk.month] + ')' : 'n/a'}`, { className: 'ws', direction: 'top', offset: [0, -6] });
      m.on('click', e => { if (dropRef.current) return; L.DomEvent.stopPropagation(e); cb.current(s.p.id); }); // in drop mode the click places a site
      g.addLayer(m);
    }
  }, [ds, results, shown, state.site, state.cooling]);
  return null;
}

function DropMarkers({ state, dropResults, onMoveDrop, onSelectDrop }: Props) {
  const map = useMap();
  const groupRef = useRef<L.LayerGroup | null>(null);
  const mv = useRef(onMoveDrop); const sd = useRef(onSelectDrop);
  useEffect(() => { mv.current = onMoveDrop; sd.current = onSelectDrop; });
  useEffect(() => { const g = L.layerGroup().addTo(map); groupRef.current = g; return () => { g.remove(); }; }, [map]);
  useEffect(() => {
    const g = groupRef.current; if (!g) return; g.clearLayers();
    state.drops.forEach((d: Drop) => {
      const sel = state.sel === d.id;
      const icon = L.divIcon({ className: '', html: `<div class="drop-icon${sel ? ' sel' : ''}" title="hypothetical data center">DC</div>`, iconSize: [22, 22], iconAnchor: [11, 11] });
      const m = L.marker([d.lat, d.lon], { icon, draggable: true, pane: 'markerPane' });
      const r = dropResults.get(d.id); const pk = r ? peak(r.r.pct) : null;
      m.bindTooltip(`<b>Hypothetical ${fmtNum(d.mw)} MW, ${d.cool === 'evap' ? 'evaporative' : d.cool === 'dry' ? 'dry' : 'US-average'} cooling</b><br>Peak share of typical flow: ${pk && pk.value >= 0 ? pct(pk.value) + ' (' + MONTHS[pk.month] + ')' : 'n/a'}<br><span style="color:#666">drag to move</span>`, { className: 'ws', direction: 'top', offset: [0, -12] });
      m.on('click', e => { L.DomEvent.stopPropagation(e); sd.current(d.id); });
      m.on('dragend', () => { const ll = m.getLatLng(); mv.current(d.id, ll.lat, ll.lng); });
      g.addLayer(m);
    });
  }, [state.drops, state.sel, dropResults]);
  return null;
}

function Focus({ focus }: { focus?: { lat: number; lon: number; k: number } | null }) {
  const map = useMap();
  useEffect(() => { if (focus) map.flyTo([focus.lat, focus.lon], Math.max(map.getZoom(), 7), { duration: 0.8 }); }, [map, focus]);
  return null;
}
export type { Site };
