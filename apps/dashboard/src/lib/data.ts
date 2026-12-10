import {
  AUTHORITY_NAMES, DEMO_AI_PRESETS, DEMO_AUTHORITIES, DEMO_CREWS, DEMO_ROUTING_RULES, STORAGE_BUCKET,
  buildDemoReports, formatRef, geohashEncode, regionFor, routeReport,
} from '@broomup/shared';
import type { Authority, Crew, RejectReason, Report, ReportEvent, ReportStatus } from '@broomup/shared';
import { DEMO_MODE } from './config';
import { compressImage } from './format';
import { supabase } from './supabase';

export interface ClearInput {
  photo: File;
  kgRemoved: number | null;
  bottles: number | null;
  note: string;
}

export interface DataSource {
  mode: 'demo' | 'live';
  loadAll(): Promise<{ reports: Report[]; crews: Crew[]; authorities: Authority[] }>;
  loadEvents(reportId: string): Promise<ReportEvent[]>;
  /** Returns an unsubscribe fn. onStatus reports realtime connection state. */
  subscribe(h: { onReport: (r: Report) => void; onEvent: (e: ReportEvent) => void; onStatus: (live: boolean) => void }): () => void;
  verify(reportId: string): Promise<void>;
  reject(reportId: string, reason: RejectReason): Promise<void>;
  assignCrew(reportId: string, crewId: string, crewName: string): Promise<void>;
  markCleared(reportId: string, input: ClearInput): Promise<void>;
  notifyWhatsApp(reportId: string, type: 'status' | 'crew_dispatch'): Promise<{ sent: boolean; detail?: unknown }>;
  simulateIncoming?(): Promise<void>;
}

// ---------------------------------------------------------------------------
// Live: Supabase (RLS: the signed-in user must have role crew/authority/admin)
// ---------------------------------------------------------------------------
class LiveSource implements DataSource {
  mode = 'live' as const;
  private db = supabase!;

  async loadAll() {
    const [r, c, a] = await Promise.all([
      this.db.from('reports').select('*').order('created_at', { ascending: false }).limit(1000),
      this.db.from('crews').select('*').order('name'),
      this.db.from('authorities').select('*'),
    ]);
    if (r.error) throw r.error;
    return { reports: (r.data ?? []) as Report[], crews: (c.data ?? []) as Crew[], authorities: (a.data ?? []) as Authority[] };
  }

  async loadEvents(reportId: string) {
    const { data, error } = await this.db.from('report_events').select('*').eq('report_id', reportId).order('created_at');
    if (error) throw error;
    return (data ?? []) as ReportEvent[];
  }

  subscribe(h: Parameters<DataSource['subscribe']>[0]) {
    const ch = this.db
      .channel('dashboard-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'reports' }, (p) => p.new && h.onReport(p.new as Report))
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'report_events' }, (p) => h.onEvent(p.new as ReportEvent))
      .subscribe((status) => h.onStatus(status === 'SUBSCRIBED'));
    return () => { this.db.removeChannel(ch); };
  }

  private async update(id: string, patch: Record<string, unknown>) {
    const { error } = await this.db.from('reports').update(patch).eq('id', id);
    if (error) throw error;
  }

  verify(id: string) { return this.update(id, { status: 'verified', status_note: 'Verified by ops desk', needs_review: false }); }
  reject(id: string, reason: RejectReason) { return this.update(id, { status: 'rejected', status_reason: reason, status_note: `Not actionable: ${reason.replace('_', ' ')}` }); }
  assignCrew(id: string, crewId: string, crewName: string) { return this.update(id, { status: 'assigned', assigned_crew_id: crewId, status_note: crewName }); }

  async markCleared(id: string, input: ClearInput) {
    const blob = await compressImage(input.photo);
    const path = `after/${id}/${crypto.randomUUID()}.jpg`;
    const up = await this.db.storage.from(STORAGE_BUCKET).upload(path, blob, { contentType: 'image/jpeg' });
    if (up.error) throw up.error;
    const url = this.db.storage.from(STORAGE_BUCKET).getPublicUrl(path).data.publicUrl;
    await this.update(id, {
      status: 'cleared', photo_after_url: url, kg_removed: input.kgRemoved, crew_bottle_count: input.bottles,
      crew_note: input.note || null, status_note: 'After photo uploaded by crew',
    });
  }

  async notifyWhatsApp(reportId: string, type: 'status' | 'crew_dispatch') {
    const { data, error } = await this.db.functions.invoke('notify-whatsapp', { body: { type, report_id: reportId } });
    if (error) throw error;
    return data as { sent: boolean; detail?: unknown };
  }
}

// ---------------------------------------------------------------------------
// Demo: in-memory, seeded from packages/shared demoData. No network at all.
// ---------------------------------------------------------------------------
class DemoSource implements DataSource {
  mode = 'demo' as const;
  private reports: Report[];
  private events: ReportEvent[];
  private handlers: Parameters<DataSource['subscribe']>[0] | null = null;
  private seq = 2200;

  constructor() {
    const seeded = buildDemoReports();
    this.reports = seeded.reports;
    this.events = seeded.events;
  }

  async loadAll() { return { reports: [...this.reports], crews: DEMO_CREWS, authorities: DEMO_AUTHORITIES }; }
  async loadEvents(id: string) { return this.events.filter((e) => e.report_id === id).sort((a, b) => a.created_at.localeCompare(b.created_at)); }

  subscribe(h: Parameters<DataSource['subscribe']>[0]) {
    this.handlers = h;
    setTimeout(() => h.onStatus(true), 300);
    return () => { this.handlers = null; };
  }

  private log(report_id: string, event_type: ReportEvent['event_type'], status: ReportStatus | null, note: string | null) {
    const e: ReportEvent = { id: crypto.randomUUID(), report_id, event_type, status, note, actor_id: null, created_at: new Date().toISOString() };
    this.events.push(e);
    this.handlers?.onEvent(e);
  }

  private patch(id: string, p: Partial<Report>, note?: string) {
    const i = this.reports.findIndex((r) => r.id === id);
    if (i < 0) throw new Error('not found');
    const prev = this.reports[i];
    const now = new Date().toISOString();
    const next: Report = { ...prev, ...p, updated_at: now };
    if (p.status && p.status !== prev.status) {
      if (p.status === 'verified') next.verified_at = now;
      if (p.status === 'assigned') { next.assigned_at = now; next.verified_at ??= now; }
      if (p.status === 'cleared') next.cleared_at = now;
      if (p.status === 'rejected') next.rejected_at = now;
    }
    this.reports[i] = next;
    this.handlers?.onReport(next);
    if (p.status && p.status !== prev.status) this.log(id, 'status_change', p.status, note ?? null);
  }

  async verify(id: string) { this.patch(id, { status: 'verified', needs_review: false }, 'Verified by ops desk'); }
  async reject(id: string, reason: RejectReason) { this.patch(id, { status: 'rejected', status_reason: reason }, `Not actionable: ${reason.replace('_', ' ')}`); }
  async assignCrew(id: string, crewId: string, crewName: string) { this.patch(id, { status: 'assigned', assigned_crew_id: crewId }, crewName); }
  async markCleared(id: string, input: ClearInput) {
    const url = URL.createObjectURL(input.photo);
    this.patch(id, { status: 'cleared', photo_after_url: url, kg_removed: input.kgRemoved, crew_bottle_count: input.bottles, crew_note: input.note || null }, 'After photo uploaded by crew');
  }
  async notifyWhatsApp(id: string, type: 'status' | 'crew_dispatch') {
    this.log(id, type === 'status' ? 'whatsapp_sent' : 'crew_dispatched', null, type === 'status' ? 'DEMO: status message would be sent on WhatsApp' : 'DEMO: job card would be sent to the crew on WhatsApp');
    return { sent: false, detail: 'demo mode: nothing was sent' };
  }

  /** Stage helper: a phone report arrives, then the AI result lands 1.6 s later, like the real pipeline. */
  async simulateIncoming() {
    const spots = [
      { lat: 24.1012, lng: 53.4361, label: 'Mirfa Public Beach', preset: 'oil' as const, source: 'app' as const },
      { lat: 24.0969, lng: 53.4288, label: 'Mirfa Public Beach (south)', preset: 'bottles' as const, source: 'whatsapp' as const },
      { lat: 24.2988, lng: 53.3105, label: 'Marawah Island', preset: 'nets' as const, source: 'app' as const },
    ];
    const s = spots[this.seq % spots.length];
    const now = new Date().toISOString();
    const id = crypto.randomUUID();
    const r: Report = {
      id, ref_code: formatRef(++this.seq), source: s.source, status: 'reported',
      reporter_id: s.source === 'app' ? 'demo-user' : null, reporter_phone: s.source === 'whatsapp' ? '971500000199' : null,
      lat: s.lat, lng: s.lng, geohash: geohashEncode(s.lat, s.lng), region: regionFor(s.lat, s.lng), location_label: s.label,
      photo_before_url: `/demo-photos/${DEMO_AI_PRESETS[s.preset].category}.svg`, photo_after_url: null, note: null,
      category: null, severity: null, bottle_count: 0, estimated_volume: null, ai_confidence: null, ai_description: null,
      ai_recommended_authority: null, ai_raw: null, needs_review: false, reporter_confirmed: false, authority_code: null,
      escalated_to: [], assigned_crew_id: null, kg_removed: null, crew_bottle_count: null, crew_note: null, status_reason: null,
      created_at: now, reported_at: now, verified_at: null, assigned_at: null, cleared_at: null, rejected_at: null, updated_at: now,
    };
    this.reports.unshift(r);
    this.handlers?.onReport(r);
    this.log(id, 'status_change', 'reported', s.source === 'whatsapp' ? 'Received via WhatsApp' : 'Submitted in app');

    await new Promise((res) => setTimeout(res, 1600));
    const ai = DEMO_AI_PRESETS[s.preset];
    const route = routeReport(DEMO_ROUTING_RULES, DEMO_CREWS, { category: ai.category, severity: ai.severity, lat: s.lat, lng: s.lng });
    this.log(id, 'ai_classified', null, `AI (demo): ${ai.category}, severity ${ai.severity}/5, ${Math.round(ai.confidence * 100)}% confidence`);
    const crewName = DEMO_CREWS.find((c) => c.id === route.crew_id)?.name;
    this.patch(id, {
      category: ai.category, severity: ai.severity, bottle_count: ai.bottle_count, estimated_volume: ai.estimated_volume,
      ai_confidence: ai.confidence, ai_description: ai.description, ai_recommended_authority: ai.recommended_authority,
      authority_code: route.authority_code, escalated_to: route.escalated_to, assigned_crew_id: route.crew_id,
      status: route.crew_id ? 'assigned' : 'verified',
    }, route.authority_code ? `Routed to ${AUTHORITY_NAMES[route.authority_code]}${crewName ? `, crew: ${crewName}` : ''}` : undefined);
  }
}

export const dataSource: DataSource = DEMO_MODE ? new DemoSource() : new LiveSource();
