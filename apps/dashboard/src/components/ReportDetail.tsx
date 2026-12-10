import { useEffect, useMemo, useState } from 'react';
import { Camera, Copy, Hand, MessageCircle, Navigation, Users } from 'lucide-react';
import {
  AUTHORITY_NAMES, CATEGORY_LABELS, REJECT_REASONS, REJECT_REASON_LABELS, STATUS_LABELS, STATUS_TRANSITIONS,
  directionsUrl, haversineKm, isHazard, pickCrew,
} from '@broomup/shared';
import type { Authority, Crew, RejectReason, Report, ReportEvent } from '@broomup/shared';
import type { DataSource } from '../lib/data';
import { clock, dateTime, formatCoords, maskPhone } from '../lib/format';
import { SeverityChip, SourceBadge, StatusText } from './Chips';
import { ClearDialog } from './ClearDialog';
import { reportTitle } from './Feed';

export function ReportDetail(props: {
  report: Report | null; reports: Report[]; crews: Crew[]; authorities: Authority[]; events: ReportEvent[];
  ds: DataSource; toast: (m: string) => void;
}) {
  const { report: r, reports, crews, events, ds, toast } = props;
  const [crewId, setCrewId] = useState<string | null>(null);
  const [clearing, setClearing] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [busy, setBusy] = useState(false);

  const suggested = useMemo(() => (r?.authority_code && r.region ? pickCrew(crews, r.authority_code, r.region, r.lat, r.lng)?.crew ?? null : null), [r, crews]);
  useEffect(() => { setCrewId(r?.assigned_crew_id ?? suggested?.id ?? null); setRejecting(false); }, [r?.id, r?.assigned_crew_id, suggested?.id]);

  if (!r) return <aside className="panel detail"><div className="empty">Select a report to see details.</div></aside>;

  const nearby = reports.filter((x) => x.id !== r.id && x.status !== 'rejected' && haversineKm(r.lat, r.lng, x.lat, x.lng) < 0.5 && Math.abs(Date.parse(x.reported_at) - Date.parse(r.reported_at)) < 86_400_000).length;
  const crew = crews.find((c) => c.id === r.assigned_crew_id);
  const allowed = STATUS_TRANSITIONS[r.status];
  const act = async (fn: () => Promise<unknown>, msg: string) => {
    setBusy(true);
    try { await fn(); toast(msg); } catch (e) { toast(`Failed: ${(e as Error).message}`); } finally { setBusy(false); }
  };
  const sortedCrews = [...crews.filter((c) => c.active)].sort((a, b) => (a.id === suggested?.id ? -1 : b.id === suggested?.id ? 1 : haversineKm(r.lat, r.lng, a.base_lat, a.base_lng) - haversineKm(r.lat, r.lng, b.base_lat, b.base_lng)));
  const bottles = r.crew_bottle_count ?? r.bottle_count ?? 0;

  return (
    <aside className="panel detail" aria-label="Report detail">
      <div className="detail-inner">
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
          <div style={{ flex: 1 }}>
            <h2 className="ltr">{r.ref_code}</h2>
            <div className="subtitle">{reportTitle(r)}, {r.location_label ?? 'location from pin'}</div>
          </div>
          <SeverityChip severity={r.severity} category={r.category} />
        </div>

        <div className={`photo ${r.photo_after_url ? 'split' : ''}`}>
          <div style={{ position: 'relative' }}>
            {r.photo_before_url ? <img src={r.photo_before_url} alt="Reporter photo" /> : null}
            <span className="lbl" style={{ insetInlineStart: 6 }}>Reporter photo, {clock(r.reported_at)}</span>
          </div>
          {r.photo_after_url && (
            <div style={{ position: 'relative' }}>
              <img src={r.photo_after_url} alt="After photo" />
              <span className="lbl" style={{ insetInlineStart: 6 }}>After {clock(r.cleared_at)}</span>
            </div>
          )}
        </div>

        {r.needs_review && r.status === 'reported' && (
          <div className="review">{r.category === 'none' ? 'AI could not see pollution in this photo.' : r.ai_confidence == null ? 'AI check did not finish.' : 'Low AI confidence.'} A person should review before dispatch.</div>
        )}
        {isHazard(r.category, r.severity) && r.status !== 'cleared' && (
          <div className="hazard-line"><Hand size={14} /> Hazard: crew should use gloves. Keep the public away.</div>
        )}

        <div className="ai-tags" aria-label="AI tags">
          {r.category && <span className="ai-tag">{CATEGORY_LABELS[r.category].en}{r.estimated_volume ? ` · ${r.estimated_volume}` : ''} {r.ai_confidence != null && <b>{Math.round(r.ai_confidence * 100)}%</b>}</span>}
          <span className="ai-tag">Plastic bottles <b>{bottles}</b>{r.crew_bottle_count != null && <span className="muted"> crew-confirmed</span>}</span>
          {r.reporter_confirmed && <span className="ai-tag">Confirmed by reporter</span>}
        </div>
        {r.ai_description && <div className="small muted">“{r.ai_description}”</div>}

        <dl className="kv">
          <dt>Location</dt>
          <dd>
            <span className="num ltr">{formatCoords(r.lat, r.lng)}</span>{' '}
            <button className="btn" style={{ padding: '1px 6px' }} title="Copy coordinates" onClick={() => { navigator.clipboard?.writeText(`${r.lat},${r.lng}`); toast('Coordinates copied'); }}><Copy size={12} /></button>
            <div className="small muted">{r.source === 'whatsapp' ? 'Pin sent in chat' : 'GPS from app'}</div>
            <a href={directionsUrl(r.lat, r.lng)} target="_blank" rel="noreferrer" style={{ display: 'inline-flex', gap: 4, alignItems: 'center' }}><Navigation size={13} /> Open in Google Maps (directions)</a>
          </dd>
          <dt>Reported</dt><dd>{dateTime(r.reported_at)}</dd>
          <dt>Source</dt><dd><SourceBadge source={r.source} /> {r.source === 'whatsapp' ? <span className="ltr num">{maskPhone(r.reporter_phone)}</span> : <span className="muted">App user</span>}</dd>
          <dt>Nearby</dt><dd>{nearby ? `${nearby} similar report${nearby > 1 ? 's' : ''} within 500 m today` : 'No similar reports nearby'}</dd>
          <dt>Route to</dt>
          <dd>
            {r.authority_code ? AUTHORITY_NAMES[r.authority_code] : <span className="muted">No rule matched, triage manually</span>}
            {r.escalated_to?.length > 0 && <div className="small muted">Copy: {r.escalated_to.join(', ')}</div>}
          </dd>
          <dt>Status</dt><dd><StatusText status={r.status} extra={r.status === 'assigned' && crew ? `${STATUS_LABELS.assigned.en}: ${crew.name}` : null} /></dd>
          {r.status === 'cleared' && (r.kg_removed != null || r.crew_note) && (<><dt>Crew</dt><dd>{r.kg_removed != null && `${r.kg_removed} kg removed. `}{r.crew_note}</dd></>)}
        </dl>

        {(allowed.includes('assigned') || r.status === 'assigned') && (
          <div className="card">
            <h4>Assign crew</h4>
            {sortedCrews.slice(0, 5).map((c) => (
              <div key={c.id} className={`crew-opt ${crewId === c.id ? 'on' : ''}`} onClick={() => setCrewId(c.id)}>
                <input type="radio" readOnly checked={crewId === c.id} />
                <div>
                  <div>{c.name}</div>
                  <div className="small muted">{haversineKm(r.lat, r.lng, c.base_lat, c.base_lng).toFixed(1)} km away{c.whatsapp_phone ? ' · on WhatsApp' : ''}</div>
                </div>
                {c.id === suggested?.id && <span className="suggest">Suggested</span>}
              </div>
            ))}
          </div>
        )}

        <div className="actions">
          {allowed.includes('assigned') && (
            <button className="btn primary" disabled={!crewId || busy || crewId === r.assigned_crew_id} onClick={() => { const c = crews.find((x) => x.id === crewId)!; act(() => ds.assignCrew(r.id, c.id, c.name), `${c.name} assigned`); }}>
              <Users size={15} /> Assign crew
            </button>
          )}
          {allowed.includes('cleared') && <button className="btn" disabled={busy} onClick={() => setClearing(true)}><Camera size={15} /> Mark cleared</button>}
          {allowed.includes('verified') && r.status === 'reported' && <button className="btn" disabled={busy} onClick={() => act(() => ds.verify(r.id), 'Verified')}>Verify</button>}
          {allowed.includes('rejected') && <button className="btn danger" disabled={busy} onClick={() => setRejecting(!rejecting)}>Not actionable…</button>}
        </div>
        {allowed.includes('cleared') && <div className="note">Mark cleared needs an after photo. Points go to the reporter then.</div>}
        {rejecting && (
          <div className="card">
            <h4>Why is it not actionable?</h4>
            <div className="actions">
              {REJECT_REASONS.map((reason: RejectReason) => (
                <button key={reason} className="btn" onClick={() => { setRejecting(false); act(() => ds.reject(r.id, reason), 'Marked not actionable'); }}>{REJECT_REASON_LABELS[reason].en}</button>
              ))}
            </div>
          </div>
        )}

        <div className="actions">
          {r.source === 'whatsapp' && <button className="btn wa" disabled={busy} onClick={() => act(async () => { const res = await ds.notifyWhatsApp(r.id, 'status'); if (!res.sent) throw new Error(String((res as any).reason ?? res.detail ?? 'not sent')); }, 'Status sent on WhatsApp')}><MessageCircle size={15} /> Send status to reporter</button>}
          {crew && <button className="btn wa" disabled={busy || (!crew.whatsapp_phone && ds.mode === 'live')} title={crew.whatsapp_phone ? '' : 'Crew has no WhatsApp number'} onClick={() => act(async () => { const res = await ds.notifyWhatsApp(r.id, 'crew_dispatch'); if (!res.sent && ds.mode === 'live') throw new Error(String(res.detail ?? 'not sent')); }, ds.mode === 'demo' ? 'Demo: job card logged (nothing sent)' : 'Job sent to crew')}><Navigation size={15} /> Send job to crew</button>}
        </div>

        <div>
          <h4 style={{ margin: '4px 0 8px', fontSize: 13 }}>Timeline</h4>
          <ol className="timeline">
            {events.map((e) => (
              <li key={e.id}>
                <span className={`dot ${e.event_type === 'status_change' ? '' : 'ev'}`} />
                <span>
                  <b>{e.event_type === 'status_change' && e.status ? STATUS_LABELS[e.status].en : e.event_type.replace('_', ' ')}</b>
                  {e.note && <div className="muted">{e.note}</div>}
                </span>
                <span className="t">{clock(e.created_at)}</span>
              </li>
            ))}
          </ol>
        </div>
      </div>
      {clearing && (
        <ClearDialog report={r} onCancel={() => setClearing(false)} onSubmit={async (input) => { await ds.markCleared(r.id, input); setClearing(false); toast('Marked cleared'); }} />
      )}
    </aside>
  );
}
