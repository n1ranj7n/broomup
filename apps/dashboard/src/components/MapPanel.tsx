import { useEffect, useRef } from 'react';
import L from '../lib/leafletGlobal';
import 'leaflet/dist/leaflet.css';
import 'leaflet.markercluster';
import 'leaflet.heat';
import { CATEGORY_LABELS, GEM2_SLICK_FRAMES, SATELLITE_DISCLAIMER, severityKey, theme } from '@broomup/shared';
import type { Crew, Report } from '@broomup/shared';
import { severityShapeMarkup } from './Chips';

export interface Layers { heat: boolean; pins: boolean; crews: boolean; satellite: boolean }

/** Approximate outline for orientation only (hand-drawn, not the official boundary). */
const MARAWAH_APPROX: L.LatLngExpression[] = [
  [24.58, 52.72], [24.6, 53.3], [24.45, 53.72], [24.22, 53.66], [24.16, 53.38], [24.08, 52.95], [24.25, 52.7],
];

export function MapPanel(props: {
  reports: Report[]; crews: Crew[]; selectedId: string | null; onSelect: (id: string) => void;
  bounds: L.LatLngBoundsExpression | null; layers: Layers; setLayers: (l: Layers) => void; slickFrame: number;
}) {
  const { reports, crews, selectedId, onSelect, bounds, layers, setLayers, slickFrame } = props;
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const groups = useRef<{ pins?: L.MarkerClusterGroup; heat?: L.Layer; crews?: L.LayerGroup; slick?: L.GeoJSON; sel?: L.Marker }>({});
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;

  useEffect(() => {
    if (!el.current || map.current) return;
    const m = L.map(el.current, { zoomControl: true, attributionControl: true }).setView([24.4, 54.0], 8);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 18,
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(m);
    L.polygon(MARAWAH_APPROX, { color: theme.colors.lagoon, weight: 1.5, dashArray: '6 6', fill: false, interactive: true })
      .bindTooltip('Marawah Marine Biosphere Reserve (approximate outline)', { sticky: true })
      .addTo(m);
    map.current = m;
    return () => { m.remove(); map.current = null; };
  }, []);

  useEffect(() => {
    if (map.current && bounds) map.current.fitBounds(bounds, { padding: [30, 30], maxZoom: 13 });
  }, [bounds]);

  // pins + clusters
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    groups.current.pins?.remove();
    if (!layers.pins) return;
    const cluster = L.markerClusterGroup({
      maxClusterRadius: 40,
      showCoverageOnHover: false,
      iconCreateFunction: (c) => {
        const n = c.getChildCount();
        const s = n < 10 ? 30 : 38;
        return L.divIcon({ html: `<div class="cluster" style="width:${s}px;height:${s}px">${n}</div>`, className: '', iconSize: [s, s] });
      },
    });
    for (const r of reports) {
      if (r.status === 'rejected') continue;
      const key = severityKey(r.severity ?? 1, r.category);
      const icon = L.divIcon({ html: severityShapeMarkup(key, 20), className: '', iconSize: [20, 20], iconAnchor: [10, 10] });
      const mk = L.marker([r.lat, r.lng], { icon, title: r.ref_code, opacity: r.status === 'cleared' ? 0.45 : 1 });
      mk.bindTooltip(`${r.ref_code} · ${r.category ? CATEGORY_LABELS[r.category].en : 'Checking photo'}`);
      mk.on('click', () => onSelectRef.current(r.id));
      cluster.addLayer(mk);
    }
    cluster.addTo(m);
    groups.current.pins = cluster;
  }, [reports, layers.pins]);

  // selected ring + label
  useEffect(() => {
    const m = map.current;
    groups.current.sel?.remove();
    const r = reports.find((x) => x.id === selectedId);
    if (!m || !r) return;
    const key = severityKey(r.severity ?? 1, r.category);
    const html = `<div style="display:flex;flex-direction:column;align-items:center;gap:2px">${severityShapeMarkup(key, 20, true)}<span class="pin-label">${r.ref_code}</span></div>`;
    groups.current.sel = L.marker([r.lat, r.lng], { icon: L.divIcon({ html, className: '', iconSize: [60, 60], iconAnchor: [30, 20] }), interactive: false, zIndexOffset: 1000 }).addTo(m);
    if (!m.getBounds().pad(-0.1).contains([r.lat, r.lng])) m.flyTo([r.lat, r.lng], Math.max(m.getZoom(), 12), { duration: 0.6 });
  }, [selectedId, reports]);

  // heat
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    groups.current.heat?.remove();
    if (!layers.heat) return;
    const pts = reports.filter((r) => r.status !== 'rejected' && r.status !== 'cleared').map((r) => [r.lat, r.lng, Math.min(1, (r.severity ?? 1) / 5 + 0.2)] as [number, number, number]);
    const s = theme.severity;
    groups.current.heat = L.heatLayer(pts, {
      radius: 32, blur: 24, maxZoom: 12, minOpacity: 0.35,
      gradient: { 0.3: s.minor.fill, 0.5: s.moderate.fill, 0.75: s.serious.fill, 1: s.hazard.fill },
    }).addTo(m);
  }, [reports, layers.heat]);

  // crews as ink squares
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    groups.current.crews?.remove();
    if (!layers.crews) return;
    const g = L.layerGroup();
    for (const c of crews.filter((x) => x.active)) {
      const code = c.authority_code.slice(0, 2) + c.id.slice(-1);
      L.marker([c.base_lat, c.base_lng], { icon: L.divIcon({ html: `<div class="crew-marker" style="width:24px;height:18px">${code}</div>`, className: '', iconSize: [24, 18] }) })
        .bindTooltip(`${c.name} (base)`)
        .addTo(g);
    }
    g.addTo(m);
    groups.current.crews = g;
  }, [crews, layers.crews]);

  // satellite "possible slick" overlay (illustrative)
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    groups.current.slick?.remove();
    if (!layers.satellite) return;
    const frame = GEM2_SLICK_FRAMES[slickFrame] ?? GEM2_SLICK_FRAMES[0];
    const fill = theme.severity.possible.fill;
    groups.current.slick = L.geoJSON(frame.geojson as GeoJSON.Feature, {
      style: { color: fill, weight: 2, dashArray: '6 4', fillColor: fill, fillOpacity: 0.18 },
    }).bindTooltip(`Possible slick, please verify · ${frame.label}<br/><small>${SATELLITE_DISCLAIMER}</small>`, { sticky: true }).addTo(m);
  }, [layers.satellite, slickFrame]);

  const toggle = (k: keyof Layers) => setLayers({ ...layers, [k]: !layers[k] });
  const s = theme.severity;
  return (
    <div className="map-wrap">
      <div ref={el} className="map" />
      <div className="legend" aria-label="Legend">
        {(['minor', 'moderate', 'serious', 'hazard'] as const).map((k) => (
          <div key={k}><span dangerouslySetInnerHTML={{ __html: severityShapeMarkup(k, 14) }} /> {s[k].label}</div>
        ))}
        <div><span style={{ width: 14, height: 10, border: `2px dashed ${s.possible.fill}`, background: s.possible.tint, display: 'inline-block' }} /> Possible slick</div>
      </div>
      <div className="map-layers">
        {([['heat', 'Hotspot heat'], ['pins', 'Pins'], ['crews', 'Crews'], ['satellite', 'Satellite flags']] as const).map(([k, label]) => (
          <button key={k} className={`pill ${layers[k] ? 'on' : ''}`} onClick={() => toggle(k)}>{label}</button>
        ))}
      </div>
    </div>
  );
}
