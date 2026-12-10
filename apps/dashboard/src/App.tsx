import { useCallback, useEffect, useMemo, useState } from 'react';
import type { LatLngBoundsExpression } from 'leaflet';
import { Activity, BarChart3, ListChecks, Map as MapIcon, Satellite, Settings, Truck, Zap } from 'lucide-react';
import { OPEN_STATUSES, theme } from '@broomup/shared';
import type { Authority, Crew, Report, ReportEvent } from '@broomup/shared';
import { DEMO_MODE } from './lib/config';
import { dataSource } from './lib/data';
import { supabase } from './lib/supabase';
import { Feed } from './components/Feed';
import { KpiStrip } from './components/KpiStrip';
import { Login } from './components/Login';
import { MapPanel, type Layers } from './components/MapPanel';
import { PublicStatus } from './components/PublicStatus';
import { ReportDetail } from './components/ReportDetail';
import { SatellitePanel } from './components/SatellitePanel';

const AREAS: Array<{ key: string; label: string; bounds: LatLngBoundsExpression | null; box?: [number, number, number, number] }> = [
  { key: 'all', label: 'All coast', bounds: [[23.9, 52.6], [25.4, 56.0]] },
  { key: 'mirfa', label: 'Al Mirfa', bounds: [[24.07, 53.39], [24.13, 53.48]], box: [24.0, 53.3, 24.2, 53.6] },
  { key: 'marawah', label: 'Marawah', bounds: [[24.26, 53.22], [24.35, 53.37]], box: [24.2, 53.1, 24.45, 53.4] },
  { key: 'corniche', label: 'Abu Dhabi', bounds: [[24.44, 54.3], [24.56, 54.45]], box: [24.4, 54.2, 24.6, 54.5] },
  { key: 'jumeirah', label: 'Jumeirah test site', bounds: [[25.15, 55.18], [25.24, 55.27]], box: [25.1, 55.1, 25.3, 55.35] },
];

export default function App() {
  const path = window.location.pathname;
  if (path.startsWith('/r/')) return <PublicStatus refCode={decodeURIComponent(path.slice(3))} />;
  return <AuthGate />;
}

function AuthGate() {
  const [state, setState] = useState<'checking' | 'out' | 'notStaff' | 'in'>(DEMO_MODE ? 'in' : 'checking');
  const check = useCallback(async () => {
    if (DEMO_MODE) return;
    const { data } = await supabase!.auth.getSession();
    if (!data.session) return setState('out');
    const { data: prof } = await supabase!.from('profiles').select('role').eq('id', data.session.user.id).maybeSingle();
    setState(prof && ['crew', 'authority', 'admin'].includes(prof.role) ? 'in' : 'notStaff');
  }, []);
  useEffect(() => {
    if (DEMO_MODE) return;
    check();
    const { data } = supabase!.auth.onAuthStateChange(() => check());
    return () => data.subscription.unsubscribe();
  }, [check]);
  if (state === 'checking') return null;
  if (state !== 'in') return <Login notStaff={state === 'notStaff'} onSignedOut={() => setState('out')} />;
  return <Dashboard />;
}

function Dashboard() {
  const [reports, setReports] = useState<Report[]>([]);
  const [crews, setCrews] = useState<Crew[]>([]);
  const [authorities, setAuthorities] = useState<Authority[]>([]);
  const [events, setEvents] = useState<ReportEvent[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadErr, setLoadErr] = useState<string | null>(null);
  const [live, setLive] = useState(false);
  const [area, setArea] = useState('all');
  const [query, setQuery] = useState('');
  const [layers, setLayers] = useState<Layers>({ heat: true, pins: true, crews: false, satellite: false });
  const [slickFrame, setSlickFrame] = useState(0);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [seen, setSeen] = useState<Set<string>>(new Set());
  const [now, setNow] = useState(Date.now());
  const [bounds, setBounds] = useState<LatLngBoundsExpression | null>(AREAS[0].bounds);

  const toast = useCallback((m: string) => { setToastMsg(m); setTimeout(() => setToastMsg(null), 2800); }, []);

  const load = useCallback(() => {
    setLoading(true); setLoadErr(null);
    dataSource.loadAll()
      .then((d) => { setReports(d.reports); setCrews(d.crews); setAuthorities(d.authorities); })
      .catch((e) => setLoadErr(e.message ?? String(e)))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
    const unsub = dataSource.subscribe({
      onReport: (r) => setReports((prev) => {
        const i = prev.findIndex((x) => x.id === r.id);
        if (i < 0) return [r, ...prev];
        const next = [...prev]; next[i] = { ...prev[i], ...r }; return next;
      }),
      onEvent: (e) => setEvents((prev) => (prev.length && prev[0].report_id === e.report_id && !prev.some((x) => x.id === e.id) ? [...prev, e] : prev)),
      onStatus: setLive,
    });
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => { unsub(); clearInterval(t); };
  }, [load]);

  useEffect(() => {
    if (!selectedId) { setEvents([]); return; }
    setSeen((s) => new Set(s).add(selectedId));
    dataSource.loadEvents(selectedId).then(setEvents).catch(() => setEvents([]));
  }, [selectedId]);

  const areaDef = AREAS.find((a) => a.key === area)!;
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return reports.filter((r) => {
      if (areaDef.box) {
        const [a, b, c, d] = areaDef.box;
        if (r.lat < a || r.lat > c || r.lng < b || r.lng > d) return false;
      }
      if (!q) return true;
      const crew = crews.find((c) => c.id === r.assigned_crew_id)?.name ?? '';
      return [r.ref_code, r.location_label ?? '', crew].some((s) => s.toLowerCase().includes(q));
    });
  }, [reports, areaDef, query, crews]);

  const selected = reports.find((r) => r.id === selectedId) ?? null;
  const newCount = reports.filter((r) => OPEN_STATUSES.includes(r.status) && !seen.has(r.id) && now - Date.parse(r.reported_at) < 15 * 60_000).length;
  const activeCrews = crews.filter((c) => c.active).length;

  return (
    <div className="shell">
      <nav className="sidebar" aria-label="Main">
        <div className="lockup"><img src="/logo.svg" alt="" /><span className="wordmark">broom<span>up</span></span></div>
        <button className="nav active"><Activity size={16} /> Live feed {newCount > 0 && <span className="badge" style={{ background: theme.severity.serious.fill }}>{newCount} new</span>}</button>
        <button className="nav" onClick={() => setBounds(areaDef.bounds)}><MapIcon size={16} /> Map</button>
        <button className="nav" onClick={() => setLayers({ ...layers, crews: !layers.crews })}><Truck size={16} /> Crews</button>
        <button className="nav" onClick={() => { setLayers({ ...layers, satellite: true }); document.getElementById('satellite-watch')?.scrollIntoView({ behavior: 'smooth' }); }}>
          <Satellite size={16} /> Satellite watch <span className="badge" style={{ background: theme.severity.possible.fill }}>1</span>
        </button>
        <button className="nav" disabled title="Not in the MVP"><ListChecks size={16} /> All reports</button>
        <button className="nav" disabled title="Not in the MVP"><BarChart3 size={16} /> Impact</button>
        <button className="nav" disabled title="Not in the MVP"><Settings size={16} /> Settings</button>
        <div className="footer">
          Al Dhafra pilot<br />{activeCrews} crews on shift
          {DEMO_MODE && <><br /><span className="demo-pill">DEMO MODE: mock data</span></>}
          {!DEMO_MODE && <><br /><button className="nav" style={{ padding: '6px 0' }} onClick={() => supabase!.auth.signOut()}>Sign out</button></>}
        </div>
      </nav>

      <main className="main">
        <header className="topbar">
          <h1>Live operations</h1>
          <span className={`live-dot ${live ? '' : 'off'}`} title={live ? 'Live' : 'Reconnecting'} />
          <div className="segmented" role="tablist" aria-label="Area">
            {AREAS.map((a) => <button key={a.key} className={a.key === area ? 'on' : ''} onClick={() => { setArea(a.key); setBounds(a.bounds); }}>{a.label}</button>)}
          </div>
          <input className="search" placeholder="Search reference, place or crew" value={query} onChange={(e) => setQuery(e.target.value)} />
          {dataSource.simulateIncoming && (
            <button className="btn" onClick={() => { dataSource.simulateIncoming!(); toast('Demo: incoming phone report'); }} title="Demo mode only"><Zap size={14} /> Simulate report</button>
          )}
          <span className="clock">{new Date(now).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Dubai' })} GST</span>
        </header>

        <KpiStrip reports={visible} loading={loading} />
        {loadErr && <div className="banner-amber">Couldn't load reports: {loadErr}. <button className="btn" onClick={load}>Try again</button></div>}

        <div className="workspace">
          <Feed reports={visible} crews={crews} selectedId={selectedId} onSelect={setSelectedId} loading={loading} live={live} seen={seen} />
          <div className="center">
            <MapPanel reports={visible} crews={crews} selectedId={selectedId} onSelect={setSelectedId} bounds={bounds} layers={layers} setLayers={setLayers} slickFrame={slickFrame} />
            <SatellitePanel
              frame={slickFrame}
              setFrame={setSlickFrame}
              onShowOnMap={() => { setLayers({ ...layers, satellite: true }); setBounds([[25.5, 55.3], [25.9, 55.85]]); }}
              onGroundCheck={() => toast('Concept: would ask app users within 10 km and the nearest crew to check the water. Nothing was sent.')}
            />
          </div>
          <ReportDetail report={selected} reports={reports} crews={crews} authorities={authorities} events={events} ds={dataSource} toast={toast} />
        </div>
      </main>
      {toastMsg && <div className="toast" role="status">{toastMsg}</div>}
    </div>
  );
}
