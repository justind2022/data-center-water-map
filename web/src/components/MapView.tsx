import { useEffect, useMemo, useRef } from 'react';
import { MapContainer, TileLayer, ZoomControl, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { Dataset, Site, WatershedFeature } from '../data/types';
import type { AppState, Drop } from '../state/url';
import type { WaterResult } from '../model/water';
import { MONTHS, peak } from '../model/water';
import { galMonth, pct, sui as fsui, fmtNum } from '../util/format';

import { LABEL_COLOR, stressColor, sitingColor, markerRadius } from '../model/colors';
export { LABEL_COLOR, STRESS_RAMP, SITING_BINS, stressColor, sitingColor, markerRadius } from '../model/colors';

interface Props {
  ds: Dataset; state: AppState; results: Map<string, WaterResult>; shown: Set<string>;
  siting: Map<string, number> | null; dropResults: Map<string, { ws: string | null; r: WaterResult }>;
  onSelectSite: (id: string | null) => void; onDrop: (lat: number, lon: number) => void;
  onMoveDrop: (id: string, lat: number, lon: number) => void; onSelectDrop: (id: string | null) => void;
  focus?: { lat: number; lon: number; k: number } | null;
}

export default function MapView(props: Props) {
  return (
    <MapContainer center={[38.3, -96.5]} zoom={4.5} zoomSnap={0.25} minZoom={3} maxZoom={12} preferCanvas style={{ height: '100%' }} attributionControl zoomControl={false}>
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

function Watersheds({ ds, state, siting, onDrop }: Props) {
  const map = useMap();
  const layerRef = useRef<L.GeoJSON | null>(null);
  const stRef = useRef({ month: state.month, layer: state.layer, siting, dropMode: state.dropMode });
  const onDropRef = useRef(onDrop);
  useEffect(() => { stRef.current = { month: state.month, layer: state.layer, siting, dropMode: state.dropMode }; onDropRef.current = onDrop; });

  const style = useMemo(() => (f?: GeoJSON.Feature) => {
    const p = (f as WatershedFeature).properties; const s = stRef.current;
    const fill = s.layer === 'siting' ? sitingColor(s.siting?.get(p.huc8)) : stressColor(p.sui[s.month]);
    return { color: '#ffffff', weight: 0.6, fillColor: fill, fillOpacity: 0.78, opacity: 0.9 };
  }, []);

  useEffect(() => {
    const gj = L.geoJSON(ds.watersheds as GeoJSON.FeatureCollection, {
      style, pane: 'overlayPane',
      attribution: 'Data: Epoch AI (CC BY 4.0) · USGS NWAA water years 2010–2020 · USGS WBD · EPRI 2025 · LBNL 2024 · operator reports',
      onEachFeature: (f, layer) => {
        const p = (f as WatershedFeature).properties;
        layer.on({
          mouseover: e => { const l = e.target as L.Path; l.setStyle({ weight: 2, color: '#191919' }); l.bringToFront();
            const s = stRef.current; const m = s.month;
            const extra = s.layer === 'siting' && s.siting ? `<br>Peak share for your data center: <b>${pct(s.siting.get(p.huc8))}</b>` : '';
            l.bindTooltip(`<b>${p.outlet_name}</b> <span style="color:#666">HUC8 ${p.huc8}</span><br>${MONTHS[m]} stress index: <b>${fsui(p.sui[m])}</b><br>Typical ${MONTHS[m]} flow: ${p.median_flow_gal[m] ? galMonth(p.median_flow_gal[m] as number) : 'n/a'}<br>Upstream area: ${fmtNum(p.upstream_km2)} km²${extra}`, { sticky: true, className: 'ws' }).openTooltip(); },
          mouseout: e => { const l = e.target as L.Path; l.setStyle({ weight: 0.6, color: '#ffffff' }); l.closeTooltip(); },
          click: e => { if (stRef.current.dropMode) { onDropRef.current(e.latlng.lat, e.latlng.lng); L.DomEvent.stopPropagation(e); } },
        });
      },
    }).addTo(map);
    layerRef.current = gj;
    return () => { gj.remove(); };
  }, [map, ds, style]);

  useEffect(() => { layerRef.current?.setStyle(style); }, [state.month, state.layer, siting, style]);
  useEffect(() => { map.getContainer().style.cursor = state.dropMode ? 'crosshair' : ''; }, [map, state.dropMode]);
  return null;
}

function SiteMarkers({ ds, state, results, shown, onSelectSite }: Props) {
  const map = useMap();
  const groupRef = useRef<L.LayerGroup | null>(null);
  const cb = useRef(onSelectSite);
  useEffect(() => { cb.current = onSelectSite; });
  useEffect(() => {
    const g = L.layerGroup().addTo(map); groupRef.current = g;
    return () => { g.remove(); };
  }, [map]);
  useEffect(() => {
    const g = groupRef.current; if (!g) return; g.clearLayers();
    const sorted = [...ds.sites].sort((a, b) => (results.get(b.p.id)?.mw ?? 0) - (results.get(a.p.id)?.mw ?? 0));
    for (const s of sorted) {
      if (!shown.has(s.p.id)) continue;
      const r = results.get(s.p.id)!; const operating = r.mw > 0;
      const mwForSize = operating ? r.mw : s.p.mw_planned;
      const sel = state.site === s.p.id;
      const m = L.circleMarker([s.lat, s.lon], {
        radius: markerRadius(mwForSize), fillColor: LABEL_COLOR[s.p.cooling_label], fillOpacity: operating ? 0.8 : 0.12,
        color: sel ? '#191919' : s.p.verified ? '#191919' : '#ffffff', weight: sel ? 3 : s.p.verified ? 2 : 1.5,
        dashArray: operating ? undefined : '3 3', pane: 'markerPane',
      });
      const pk = peak(r.pct);
      m.bindTooltip(`<b>${s.p.name}</b><br>${operating ? fmtNum(r.mw) + ' MW' : 'planned ' + fmtNum(s.p.mw_planned) + ' MW'} · ${s.p.cooling_label}${s.p.verified ? ' · verified' : ''}<br>Peak share of typical flow: ${pk.value >= 0 ? pct(pk.value) + ' (' + MONTHS[pk.month] + ')' : 'n/a'}`, { className: 'ws', direction: 'top', offset: [0, -6] });
      m.on('click', e => { L.DomEvent.stopPropagation(e); cb.current(s.p.id); });
      g.addLayer(m);
    }
  }, [ds, results, shown, state.site]);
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
