import { useEffect, useMemo, useRef } from 'react';
import { cityState } from '../util/place';
import { peakText } from '../util/peak';
import { tipHtml, type TipRow } from '../util/tip';
import { MapContainer, TileLayer, ZoomControl, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { Dataset, Monthly, Site, WatershedFeature } from '../data/types';
import type { AppState, Drop } from '../state/url';
import type { WaterResult } from '../model/water';
import type { WatershedImpact } from '../model/analysis';
import { MONTHS, peak, shownCooling, dotWaterGalYr } from '../model/water';
import { galMonth, pct, sui as fsui, fmtNum, mgd } from '../util/format';

import { LABEL_COLOR, SITING_RAMP, gridColor, stressColor, sitingColor, waterRadius } from '../model/colors';
import { HL } from '../content/highlights';

interface Props {
  ds: Dataset; state: AppState; results: Map<string, WaterResult>; shown: Set<string>;
  impact: Map<string, WatershedImpact> | null; preview: Map<string, Monthly> | null; dropResults: Map<string, { ws: string | null; r: WaterResult }>;
  onSelectSite: (id: string | null) => void; onDrop: (lat: number, lon: number) => void;
  onMoveDrop: (id: string, lat: number, lon: number) => void; onSelectDrop: (id: string | null) => void;
  focus?: { lat: number; lon: number; k: number } | null;
}

/** Lower 48 (display extent only). */
const US_BOUNDS: L.LatLngBoundsExpression = [[24.4, -124.9], [49.5, -66.9]];
/** Southern and eastern edge of the lower 48 (approximate), to check the country against the legend. */
const US_COAST: [number, number][] = [[25.9, -97.2], [28, -97], [29.3, -94.8], [29, -89.2], [30.2, -85.8], [27.8, -82.8], [25.1, -81.1], [24.5, -81.8], [25.3, -80.2], [27, -80], [30.5, -81.4], [32, -80.8], [33.8, -78], [35.2, -75.5], [37, -75.9], [40.5, -74], [41.3, -70]];

export default function MapView(props: Props) {
  return (
    <MapContainer center={[38.3, -96.5]} zoom={4.5} zoomSnap={0.25} minZoom={3} maxZoom={12} preferCanvas style={{ height: '100%' }} attributionControl zoomControl={false}>
      <FitUS />
      <ZoomControl position="topright" />
      <TileLayer url="https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}" className="leaflet-base-tiles" attribution='Map: Esri, HERE, Garmin, &copy; OpenStreetMap contributors, and the GIS User Community' maxNativeZoom={16} />
      <Watersheds {...props} />
      <StateBorders lines={props.ds.stateBorders} />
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
    map.attributionControl?.getContainer()?.setAttribute('data-hl', HL.mapCredits);
    map.attributionControl?.setPrefix(false); // just the credits; every source is listed on Methods and sources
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
        const fitAbove = (below: number) => map.fitBounds(US_BOUNDS, { animate: false,
          paddingTopLeft: [6 + (left ? left.right - box.left : 0), 6],
          paddingBottomRight: [6 + (right ? box.right - right.left : 0), 6 + below] });
        // Use as much of the map's height as possible: only lift the country as far as it takes to keep its coast off the legend.
        const full = bottom ? box.bottom - bottom.top : credit;
        const hits = () => !!bottom && US_COAST.some(c => { const p = map.latLngToContainerPoint(c); return p.x > bottom.left - box.left - 12 && p.y > bottom.top - box.top - 12; });
        for (let below = credit; ; below += 20) { fitAbove(Math.min(below, full)); if (below >= full || !hits()) break; }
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

/** State borders and the US outline over the watershed colors and under the circles: same canvas, drawn in that order. A pale edge keeps the line visible on dark colors. */
function StateBorders({ lines }: { lines: GeoJSON.FeatureCollection | null }) {
  const map = useMap();
  useEffect(() => {
    if (!lines) return;
    const g = L.layerGroup([{ color: '#ffffff', extra: 1.4, opacity: 0.45 }, { color: '#6b6b6b', extra: 0, opacity: 0.7 }]
      .map(({ color, extra, opacity }) => L.geoJSON(lines, { style: f => ({ color, opacity, fill: false, weight: (f?.properties.kind === 'country' ? 1.2 : 0.9) + extra }), interactive: false, pane: 'overlayPane' }))).addTo(map);
    return () => { g.remove(); };
  }, [map, lines]);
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
      return v == null ? { color: '#ffffff', weight: 0.6, fillColor: '#ffffff', fillOpacity: 0.35, opacity: 0.9 } : { color: SITING_RAMP[6], weight: 1.4, fillColor: sitingColor(v), fillOpacity: 0.95, opacity: 1 }; // outlined: many are small and sit under a circle
    }
    if (s.layer === 'grid') return { color: '#ffffff', weight: 0.6, fillColor: gridColor(p.ba_factor_l_per_kwh), fillOpacity: 0.85, opacity: 0.9 };
    return { color: '#ffffff', weight: 0.6, fillColor: stressColor(p.sui[s.month]), fillOpacity: 0.78, opacity: 0.9 };
  }, []);

  useEffect(() => {
    const gj = L.geoJSON(ds.watersheds as GeoJSON.FeatureCollection, {
      style, pane: 'overlayPane',
      attribution: 'Data: Epoch AI (CC BY 4.0), USGS',
      onEachFeature: (f, layer) => {
        const p = (f as WatershedFeature).properties;
        layer.on({
          mouseover: e => { const l = e.target as L.Path; l.setStyle({ weight: 2, color: '#191919' });
            const s = stRef.current; const m = s.month;
            const im = s.impact?.get(p.huc8);
            const pv = s.preview?.get(p.huc8)?.[m];
            const coolWord = s.dropCool === 'evap' ? 'evaporative' : s.dropCool === 'dry' ? 'dry-cooled' : 'US-average';
            const rows: TipRow[] = [
              { label: `Water stress, ${MONTHS[m]}`, value: `${fsui(p.sui[m])} of 1`, color: s.preview || s.layer !== 'sui' ? undefined : stressColor(p.sui[m]) },
              { label: `Typical flow, ${MONTHS[m]}`, value: p.median_flow_gal[m] ? galMonth(p.median_flow_gal[m] as number) : 'n/a' },
            ];
            if (s.preview) rows.push({ label: `Direct % of flow, ${MONTHS[m]}`, value: pct(pv), color: pv == null ? undefined : sitingColor(pv) });
            else if (s.layer === 'grid') rows.push({ label: 'Indirect water', value: `${p.ba_factor_l_per_kwh.toFixed(2)} L per kWh`, color: gridColor(p.ba_factor_l_per_kwh) });
            else if (s.layer === 'impact' && im) rows.push({ label: `Direct % of flow, ${MONTHS[m]}`, value: pct(im.pct[m]), color: sitingColor(im.pct[m] ?? undefined) });
            const foot = s.preview ? `For a ${fmtNum(s.dropMw)} MW ${coolWord} site. Click to place it.` : s.layer === 'grid' ? `Grid: ${p.ba_name}` : s.layer !== 'impact' ? undefined : im ? `${im.n} data center${im.n === 1 ? '' : 's'} here` : 'No data center here';
            l.bindTooltip(tipHtml({ title: p.outlet_name, sub: 'Watershed', rows, foot }), { sticky: true, opacity: 1, className: 'ws', direction: (e as L.LeafletMouseEvent).containerPoint.x + 315 > map.getSize().x ? 'left' : 'right' }).openTooltip(); },
          mouseout: e => { const l = e.target as L.Path; gj.resetStyle(l); l.closeTooltip(); },
        });
      },
    }).addTo(map);
    layerRef.current = gj;
    gj.bringToBack(); // always under the borders and circles, even if this layer is re-added after them
    return () => { gj.remove(); };
  }, [map, ds, style]);

  useEffect(() => { layerRef.current?.setStyle(style); if (state.layer === 'impact' && !preview) layerRef.current?.eachLayer(l => { if (!impact?.has((l as L.Polygon & { feature: WatershedFeature }).feature.properties.huc8)) (l as L.Polygon).bringToBack(); }); } // outlines over their neighbors, still under the circles
  , [state.month, state.layer, impact, preview, style]);
  useEffect(() => {
    const onClick = (e: L.LeafletMouseEvent) => { if (stRef.current.dropMode) onDropRef.current(e.latlng.lat, e.latlng.lng); };
    map.on('click', onClick);
    return () => { map.off('click', onClick); };
  }, [map]);
  useEffect(() => { map.getContainer().style.cursor = state.dropMode ? 'crosshair' : ''; }, [map, state.dropMode]);
  return null;
}

/** The circles have their own layer above the place names, so a city label never covers one. SVG, because only the circles
 *  themselves catch the mouse: everywhere else it passes through to the watersheds underneath. */
const SITES_PANE = 'sites';

function SiteMarkers({ ds, state, results, shown, onSelectSite }: Props) {
  const map = useMap();
  const groupRef = useRef<L.LayerGroup | null>(null);
  const renderer = useRef<L.Renderer | null>(null);
  const cb = useRef(onSelectSite); const dropRef = useRef(state.dropMode);
  useEffect(() => { cb.current = onSelectSite; dropRef.current = state.dropMode; });
  useEffect(() => {
    if (!map.getPane(SITES_PANE)) map.createPane(SITES_PANE).style.zIndex = '550'; // place names are 500, dropped sites 600
    renderer.current ??= L.svg({ pane: SITES_PANE });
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
        pane: SITES_PANE, renderer: renderer.current ?? undefined,
        radius: waterRadius(water.get(s.p.id)!), fillColor: LABEL_COLOR[cool], fillOpacity: !operating ? 0.12 : state.layer === 'impact' ? 0.3 : 0.8, // see-through on the % of flow layer, so the watershed under it shows
        color: sel || r.basis === 'reported' ? '#191919' : '#ffffff', weight: sel ? 3 : r.basis === 'reported' ? 2 : 1.5, // dark ring = the operator’s own figure in this view
        dashArray: operating ? undefined : '3 3',
      });
      const pk = peakText(r.pct);
      const basis = r.basis === 'reported' ? `Verified: ${s.p.verified_kind === 'statement' ? 'stated' : 'reported'}` : 'Estimated';
      const gap = waterRadius(water.get(s.p.id)!) + 2;
      m.on('mouseover', () => { // above the circle, or below it when the box wouldn't fit under the map's top edge
        const t = m.getTooltip(); const below = map.latLngToContainerPoint(m.getLatLng()).y < 170 + gap;
        if (t) { t.options.direction = below ? 'bottom' : 'top'; t.options.offset = L.point(0, below ? gap : -gap); }
      });
      m.bindTooltip(tipHtml({
        title: s.p.name, dot: LABEL_COLOR[cool], sub: [cityState(s.p), `${fmtNum(operating ? r.mw : s.p.mw_planned)} MW${operating ? '' : ' planned'}`, cool].filter(Boolean).join(' · '),
        rows: [
          { label: 'Direct water use', value: `${mgd(operating ? r.directGalYr : water.get(s.p.id)!)} million gal/day` },
          { label: 'Indirect water use', value: `${mgd(r.indirectGalYr)} million gal/day` },
          { label: 'Direct % of flow', value: `${pk.share}${pk.month && ` (${pk.month} peak)`}` },
        ], foot: `${basis} · Click for details` }), { className: 'ws', opacity: 1, direction: 'top', offset: [0, -gap] });
      m.on('click', e => { if (dropRef.current) return; L.DomEvent.stopPropagation(e); cb.current(s.p.id); }); // in drop mode the click places a site
      g.addLayer(m);
    }
  }, [ds, results, shown, state.site, state.cooling, state.layer]);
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
      m.bindTooltip(tipHtml({
        title: 'Hypothetical data center', sub: `${fmtNum(d.mw)} MW · ${d.cool === 'evap' ? 'Evaporative' : d.cool === 'dry' ? 'Dry' : 'US average'}`,
        rows: [{ label: 'Direct % of flow', value: pk && pk.value >= 0 ? `${pct(pk.value)} (${MONTHS[pk.month]} peak)` : 'n/a' }], foot: 'Estimated · Drag to move' }), { className: 'ws', opacity: 1, direction: 'top', offset: [0, -12] });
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
