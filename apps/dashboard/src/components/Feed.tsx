import { useEffect, useMemo, useRef, useState } from 'react';
import { CATEGORY_LABELS, OPEN_STATUSES, severityKey, theme } from '@broomup/shared';
import type { Crew, Report } from '@broomup/shared';
import { relTime } from '../lib/format';
import { SeverityChip, SourceBadge, StatusText } from './Chips';

type SevKey = 'minor' | 'moderate' | 'serious' | 'hazard';
const SEV_KEYS: SevKey[] = ['hazard', 'serious', 'moderate', 'minor'];

export function reportTitle(r: Report): string {
  if (!r.category) return 'Checking photo…';
  const base = CATEGORY_LABELS[r.category].en;
  const bottles = r.crew_bottle_count ?? r.bottle_count;
  return r.category === 'plastic_bottles' && bottles ? `${base}, ${bottles} found` : base;
}

export function Feed(props: {
  reports: Report[]; crews: Crew[]; selectedId: string | null; onSelect: (id: string) => void;
  loading: boolean; live: boolean; seen: Set<string>;
}) {
  const { reports, crews, selectedId, onSelect, loading, live, seen } = props;
  const [sort, setSort] = useState<'new' | 'severe'>('new');
  const [scope, setScope] = useState<'open' | 'all' | 'cleared'>('open');
  const [sev, setSev] = useState<Set<SevKey>>(new Set());
  const [newCount, setNewCount] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);
  const firstIds = useRef<string[]>([]);

  const scoped = reports.filter((r) => (scope === 'all' ? true : scope === 'open' ? OPEN_STATUSES.includes(r.status) : r.status === 'cleared'));
  const counts = SEV_KEYS.reduce<Record<SevKey, number>>((a, k) => ({ ...a, [k]: scoped.filter((r) => r.severity != null && severityKey(r.severity, r.category) === k).length }), { hazard: 0, serious: 0, moderate: 0, minor: 0 });
  const rows = useMemo(() => {
    const f = scoped.filter((r) => sev.size === 0 || (r.severity != null && sev.has(severityKey(r.severity, r.category))));
    return f.sort((a, b) => (sort === 'new' ? b.reported_at.localeCompare(a.reported_at) : (b.severity ?? 0) - (a.severity ?? 0) || b.reported_at.localeCompare(a.reported_at)));
  }, [scoped, sev, sort]);

  // Design: if the user scrolled down, show "N new reports" instead of shifting the list.
  useEffect(() => {
    const ids = rows.map((r) => r.id);
    const added = ids.filter((id) => !firstIds.current.includes(id)).length;
    if (firstIds.current.length && added && (listRef.current?.scrollTop ?? 0) > 40) setNewCount((n) => n + added);
    firstIds.current = ids;
  }, [rows]);

  // Keyboard: up/down moves selection
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT' || (e.target as HTMLElement)?.tagName === 'TEXTAREA') return;
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      const i = rows.findIndex((r) => r.id === selectedId);
      const next = rows[Math.min(rows.length - 1, Math.max(0, i + (e.key === 'ArrowDown' ? 1 : -1)))];
      if (next) { onSelect(next.id); e.preventDefault(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [rows, selectedId, onSelect]);

  const toggle = (k: SevKey) => setSev((s) => { const n = new Set(s); n.has(k) ? n.delete(k) : n.add(k); return n; });

  return (
    <section className="panel feed" aria-label="Live feed">
      <div className="panel-head">
        <h2>Incoming</h2>
        <select value={scope} onChange={(e) => setScope(e.target.value as typeof scope)} aria-label="Status filter">
          <option value="open">Open</option><option value="cleared">Cleared</option><option value="all">All</option>
        </select>
        <select style={{ marginInlineStart: 0 }} value={sort} onChange={(e) => setSort(e.target.value as typeof sort)} aria-label="Sort">
          <option value="new">Newest first</option><option value="severe">Most severe</option>
        </select>
      </div>
      <div className="pills">
        <button className={`pill ${sev.size === 0 ? 'on' : ''}`} onClick={() => setSev(new Set())}>All</button>
        {SEV_KEYS.map((k) => (
          <button key={k} className={`pill ${sev.has(k) ? 'on' : ''}`} onClick={() => toggle(k)}>
            <span className="sw" style={{ background: theme.severity[k].fill }} /> {theme.severity[k].label} <span className="num">{counts[k]}</span>
          </button>
        ))}
      </div>
      {!live && !loading && <div className="banner-amber">Live updates paused. Reconnecting…</div>}
      {newCount > 0 && (
        <button className="banner-info" style={{ border: 0, cursor: 'pointer' }} onClick={() => { listRef.current?.scrollTo({ top: 0, behavior: 'smooth' }); setNewCount(0); }}>
          {newCount} new report{newCount > 1 ? 's' : ''}, show
        </button>
      )}
      <div className="rows" ref={listRef} onScroll={(e) => { if ((e.target as HTMLDivElement).scrollTop < 20) setNewCount(0); }}>
        {loading && Array.from({ length: 6 }, (_, i) => <div key={i} className="skeleton" />)}
        {!loading && rows.length === 0 && <div className="empty">No open reports on this stretch of coast. New ones appear here live.</div>}
        {rows.map((r) => {
          const isNew = !seen.has(r.id) && Date.now() - Date.parse(r.reported_at) < 15 * 60_000;
          const crew = crews.find((c) => c.id === r.assigned_crew_id);
          return (
            <div key={r.id} className={`row ${r.id === selectedId ? 'selected' : ''}`} onClick={() => onSelect(r.id)}>
              <div className="bar" style={{ background: r.severity ? theme.severity[severityKey(r.severity, r.category)].fill : theme.colors.line }} />
              <img className="thumb" src={r.photo_before_url ?? '/demo-photos/other.svg'} alt="" loading="lazy" />
              <div>
                <div className="title">
                  {reportTitle(r)} {isNew && <span className="tag-new">New</span>}
                  <span className="time">{relTime(r.reported_at)}</span>
                </div>
                <div className="place">{r.location_label ?? 'Pin received'} · <span className="ltr">{r.ref_code}</span></div>
                <div className="badges">
                  <SeverityChip severity={r.severity} category={r.category} />
                  <SourceBadge source={r.source} />
                  <StatusText status={r.status} extra={r.status === 'assigned' && crew ? crew.name : r.needs_review && r.status === 'reported' ? 'Needs review' : null} />
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
