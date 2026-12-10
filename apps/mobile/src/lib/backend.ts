import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  AUTHORITY_NAMES, DEMO_AI_PRESETS, DEMO_CREWS, DEMO_REWARDS, DEMO_ROUTING_RULES, STORAGE_BUCKET,
  balanceOf, buildDemoReports, canRedeem, formatRef, geohashEncode, pointsForTransition, regionFor, routeReport, voucherCode,
} from '@broomup/shared';
import type { AiClassification, Category, DemoPreset, PendingReport, PointsEntry, Redemption, Report, ReportEvent, ReportStatus, Reward, UploadOutcome } from '@broomup/shared';
import { NonRetryableError } from '@broomup/shared';
import { DEMO_MODE } from './config';
import { photoExists, readBytes } from './photo';
import { supabase } from './supabase';

export interface NearbyReport {
  id: string; ref_code: string; lat: number; lng: number; category: Category | null; severity: number | null;
  status: ReportStatus; source: 'app' | 'whatsapp'; reported_at: string; distance_km?: number;
}

export interface AnalyzeResult {
  status: ReportStatus;
  classification: AiClassification | null;
  ai_error: string | null;
  authority_name: string | null;
  crew_name: string | null;
}

export interface Edits { category?: Category; severity?: number; bottle_count?: number; note?: string }
export interface Session { userId: string; email: string | null; isGuest: boolean; createdAt: string }

export interface Backend {
  mode: 'demo' | 'live';
  getSession(): Promise<Session | null>;
  signInWithOtp(email: string): Promise<void>;
  verifyOtp(email: string, code: string): Promise<void>;
  continueAsGuest(): Promise<void>;
  signOut(): Promise<void>;
  nearby(lat: number, lng: number, radiusKm?: number): Promise<NearbyReport[]>;
  myReports(): Promise<Report[]>;
  report(id: string): Promise<Report | null>;
  events(reportId: string): Promise<ReportEvent[]>;
  /** Upload the photo and insert the report row (status reported). Used by the offline queue. */
  uploadReport(item: PendingReport): Promise<UploadOutcome>;
  analyze(reportId: string): Promise<AnalyzeResult>;
  confirm(reportId: string, edits: Edits): Promise<AnalyzeResult>;
  ledger(): Promise<PointsEntry[]>;
  rewards(): Promise<Reward[]>;
  redeem(rewardId: string): Promise<Redemption>;
  subscribeMine(onChange: (r: Report) => void): () => void;
  setDemoPreset?(p: DemoPreset): void;
  getDemoPreset?(): DemoPreset;
}

const isNetworkError = (e: unknown) => /network|fetch|timeout|offline|Failed to fetch/i.test(String((e as Error)?.message ?? e));

// ---------------------------------------------------------------------------
// Live (Supabase)
// ---------------------------------------------------------------------------
class LiveBackend implements Backend {
  mode = 'live' as const;
  private db = supabase!;

  async getSession(): Promise<Session | null> {
    const { data } = await this.db.auth.getSession();
    const u = data.session?.user;
    return u ? { userId: u.id, email: u.email ?? null, isGuest: Boolean(u.is_anonymous), createdAt: u.created_at } : null;
  }
  async signInWithOtp(email: string) {
    const { error } = await this.db.auth.signInWithOtp({ email, options: { shouldCreateUser: true } });
    if (error) throw error;
  }
  async verifyOtp(email: string, code: string) {
    const { error } = await this.db.auth.verifyOtp({ email, token: code, type: 'email' });
    if (error) throw error;
  }
  /** Needs "Anonymous sign-ins" enabled in Supabase Auth settings. */
  async continueAsGuest() {
    const { error } = await this.db.auth.signInAnonymously();
    if (error) throw error;
  }
  async signOut() { await this.db.auth.signOut(); }

  async nearby(lat: number, lng: number, radiusKm = 5) {
    const { data, error } = await this.db.rpc('nearby_reports', { p_lat: lat, p_lng: lng, p_radius_km: radiusKm });
    if (error) throw error;
    const dayAgo = Date.now() - 86_400_000;
    return ((data ?? []) as NearbyReport[]).filter((r) => Date.parse(r.reported_at) > dayAgo);
  }
  async myReports() {
    const s = await this.getSession();
    if (!s) return [];
    const { data, error } = await this.db.from('reports').select('*').eq('reporter_id', s.userId).order('created_at', { ascending: false });
    if (error) throw error;
    return (data ?? []) as Report[];
  }
  async report(id: string) {
    const { data } = await this.db.from('reports').select('*').eq('id', id).maybeSingle();
    return (data as Report) ?? null;
  }
  async events(reportId: string) {
    const { data, error } = await this.db.from('report_events').select('*').eq('report_id', reportId).order('created_at');
    if (error) throw error;
    return (data ?? []) as ReportEvent[];
  }

  async uploadReport(item: PendingReport): Promise<UploadOutcome> {
    if (!(await photoExists(item.photoUri))) throw new NonRetryableError('photo_missing');
    const s = await this.getSession();
    if (!s) throw new Error('not signed in'); // retry later, after sign-in
    const path = `${s.userId}/${item.localId}.jpg`; // localId makes retries idempotent (upsert)
    const bytes = await readBytes(item.photoUri);
    const up = await this.db.storage.from(STORAGE_BUCKET).upload(path, bytes, { contentType: 'image/jpeg', upsert: true });
    if (up.error) throw up.error;
    const url = this.db.storage.from(STORAGE_BUCKET).getPublicUrl(path).data.publicUrl;
    // Retry safety: if a previous attempt inserted the row but the response was lost, reuse it.
    const existing = await this.db.from('reports').select('id, ref_code').eq('photo_before_path', path).maybeSingle();
    if (existing.data) return { reportId: existing.data.id, refCode: existing.data.ref_code };
    const { data, error } = await this.db.from('reports').insert({
      reporter_id: s.userId, source: 'app', lat: item.lat, lng: item.lng, location_accuracy_m: item.accuracy ?? null,
      photo_before_path: path, photo_before_url: url, note: item.note ?? null,
      reported_at: item.capturedAt, created_at: item.capturedAt, // design: keep the original capture time
    }).select('id, ref_code').single();
    if (error) {
      if (error.code === '42501' || error.code === '23514') throw new NonRetryableError(error.message);
      throw error;
    }
    return { reportId: data.id, refCode: data.ref_code };
  }

  private async invoke(body: Record<string, unknown>, timeoutMs: number): Promise<AnalyzeResult> {
    const call = this.db.functions.invoke('analyze-report', { body });
    const timeout = new Promise<never>((_, rej) => setTimeout(() => rej(new Error('timeout')), timeoutMs));
    const { data, error } = (await Promise.race([call, timeout])) as Awaited<typeof call>;
    if (error) throw error;
    return data as AnalyzeResult;
  }
  analyze(reportId: string) { return this.invoke({ report_id: reportId, mode: 'analyze' }, 20_000); }
  confirm(reportId: string, edits: Edits) {
    return this.invoke({ report_id: reportId, mode: 'confirm', ...edits }, 15_000);
  }

  async ledger() {
    const { data, error } = await this.db.from('points_ledger').select('*').order('created_at', { ascending: false });
    if (error) throw error;
    return (data ?? []) as PointsEntry[];
  }
  async rewards() {
    const { data, error } = await this.db.from('rewards').select('*').order('cost_points');
    if (error) throw error;
    return (data ?? []) as Reward[];
  }
  async redeem(rewardId: string) {
    const { data, error } = await this.db.rpc('redeem_reward', { p_reward_id: rewardId });
    if (error) throw error;
    return data as Redemption;
  }
  subscribeMine(onChange: (r: Report) => void) {
    const ch = this.db.channel('my-reports')
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'reports' }, (p) => onChange(p.new as Report))
      .subscribe();
    return () => { this.db.removeChannel(ch); };
  }
}

// ---------------------------------------------------------------------------
// Demo (no network). Persists to AsyncStorage. Simulates crew progress after a report is sent.
// ---------------------------------------------------------------------------
const DEMO_KEY = 'broomup.demo.v1';
interface DemoState { session: Session | null; reports: Report[]; events: ReportEvent[]; ledger: PointsEntry[]; redemptions: Redemption[]; seq: number; preset: DemoPreset }

class DemoBackend implements Backend {
  mode = 'demo' as const;
  private state: DemoState | null = null;
  private listeners = new Set<(r: Report) => void>();
  private presetCycle: DemoPreset[] = ['bottles', 'oil', 'litter', 'nets', 'tar'];

  private async s(): Promise<DemoState> {
    if (this.state) return this.state;
    const raw = await AsyncStorage.getItem(DEMO_KEY);
    this.state = raw ? JSON.parse(raw) : { session: null, reports: [], events: [], ledger: [], redemptions: [], seq: 3000, preset: 'bottles' };
    return this.state!;
  }
  private async save() { if (this.state) await AsyncStorage.setItem(DEMO_KEY, JSON.stringify(this.state)); }
  private delay(ms: number) { return new Promise((r) => setTimeout(r, ms)); }

  async getSession() { return (await this.s()).session; }
  async signInWithOtp() { await this.delay(500); }
  async verifyOtp(email: string) {
    const st = await this.s();
    st.session = { userId: 'demo-user', email, isGuest: false, createdAt: new Date().toISOString() };
    await this.save();
  }
  async continueAsGuest() {
    const st = await this.s();
    st.session = { userId: 'demo-guest', email: null, isGuest: true, createdAt: new Date().toISOString() };
    await this.save();
  }
  async signOut() { const st = await this.s(); st.session = null; await this.save(); }

  async nearby(lat: number, lng: number) {
    const seeded = buildDemoReports().reports;
    const mine = (await this.s()).reports;
    return [...mine, ...seeded].filter((r) => r.status !== 'rejected').map((r) => ({ ...r }));
  }
  async myReports() { const st = await this.s(); return st.reports.filter((r) => r.reporter_id === st.session?.userId); }
  async report(id: string) {
    const st = await this.s();
    return st.reports.find((r) => r.id === id) ?? buildDemoReports().reports.find((r) => r.id === id) ?? null;
  }
  async events(id: string) { return (await this.s()).events.filter((e) => e.report_id === id); }

  private log(st: DemoState, report_id: string, event_type: ReportEvent['event_type'], status: ReportStatus | null, note: string | null) {
    st.events.push({ id: `${report_id}-${st.events.length}`, report_id, event_type, status, note, actor_id: null, created_at: new Date().toISOString() });
  }

  async uploadReport(item: PendingReport): Promise<UploadOutcome> {
    await this.delay(700);
    const st = await this.s();
    const id = `demo-${item.localId}`;
    if (st.reports.some((r) => r.id === id)) return { reportId: id, refCode: st.reports.find((r) => r.id === id)!.ref_code };
    const at = item.capturedAt ?? new Date().toISOString();
    const r: Report = {
      id, ref_code: formatRef(++st.seq), source: 'app', status: 'reported', reporter_id: st.session?.userId ?? 'demo-guest', reporter_phone: null,
      lat: item.lat, lng: item.lng, geohash: geohashEncode(item.lat, item.lng), region: regionFor(item.lat, item.lng), location_label: null,
      photo_before_url: item.photoUri, photo_after_url: null, note: item.note ?? null, category: null, severity: null, bottle_count: 0,
      estimated_volume: null, ai_confidence: null, ai_description: null, ai_recommended_authority: null, ai_raw: null, needs_review: false,
      reporter_confirmed: false, authority_code: null, escalated_to: [], assigned_crew_id: null, kg_removed: null, crew_bottle_count: null,
      crew_note: null, status_reason: null, created_at: at, reported_at: at, verified_at: null, assigned_at: null, cleared_at: null, rejected_at: null, updated_at: at,
    };
    st.reports.unshift(r);
    this.log(st, id, 'status_change', 'reported', 'Submitted in app');
    await this.save();
    return { reportId: id, refCode: r.ref_code };
  }

  async analyze(reportId: string): Promise<AnalyzeResult> {
    await this.delay(1800); // feels like a real vision call
    const st = await this.s();
    const ai = DEMO_AI_PRESETS[st.preset];
    st.preset = this.presetCycle[(this.presetCycle.indexOf(st.preset) + 1) % this.presetCycle.length];
    const r = st.reports.find((x) => x.id === reportId);
    if (!r) throw new Error('not found');
    Object.assign(r, { category: ai.category, severity: ai.severity, bottle_count: ai.bottle_count, estimated_volume: ai.estimated_volume, ai_confidence: ai.confidence, ai_description: ai.description, ai_recommended_authority: ai.recommended_authority });
    this.log(st, reportId, 'ai_classified', null, `AI (demo): ${ai.category}, severity ${ai.severity}/5`);
    await this.save();
    return { status: 'reported', classification: ai, ai_error: null, authority_name: null, crew_name: null };
  }

  private async transition(id: string, status: ReportStatus, patch: Partial<Report>, note: string | null) {
    const st = await this.s();
    const r = st.reports.find((x) => x.id === id);
    if (!r || r.status === status) return;
    const prev = r.status;
    const now = new Date().toISOString();
    Object.assign(r, patch, { status, updated_at: now });
    if (status === 'verified') r.verified_at = now;
    if (status === 'assigned') { r.assigned_at = now; r.verified_at ??= now; }
    if (status === 'cleared') r.cleared_at = now;
    this.log(st, id, 'status_change', status, note);
    if (r.reporter_id && r.reporter_id !== 'demo-guest') {
      const today = st.ledger.filter((e) => e.points > 0 && e.reason !== 'redemption' && e.created_at.slice(0, 10) === now.slice(0, 10)).reduce((s, e) => s + e.points, 0);
      for (const e of pointsForTransition(prev, status, r, st.ledger, today)) st.ledger.unshift({ ...e, id: `${id}-${e.reason}`, redemption_id: null, created_at: now });
    }
    await this.save();
    this.listeners.forEach((l) => l({ ...r }));
  }

  async confirm(reportId: string, edits: Edits): Promise<AnalyzeResult> {
    await this.delay(500);
    const st = await this.s();
    const r = st.reports.find((x) => x.id === reportId);
    if (!r) throw new Error('not found');
    Object.assign(r, { ...edits, reporter_confirmed: true });
    const route = routeReport(DEMO_ROUTING_RULES, DEMO_CREWS, { category: r.category ?? 'other', severity: r.severity ?? 1, lat: r.lat, lng: r.lng });
    r.authority_code = route.authority_code;
    r.escalated_to = route.escalated_to;
    this.log(st, reportId, 'reporter_confirmed', null, 'Confirmed by you');
    await this.save();
    const crew = DEMO_CREWS.find((c) => c.id === route.crew_id);
    await this.transition(reportId, 'verified', {}, route.authority_code ? `Routed to ${AUTHORITY_NAMES[route.authority_code]}` : null);
    // Simulated crew progress so the timeline, push and points can be shown on stage.
    setTimeout(() => crew && this.transition(reportId, 'assigned', { assigned_crew_id: crew.id }, crew.name), 8000);
    setTimeout(() => this.transition(reportId, 'cleared', { photo_after_url: 'demo:cleared', kg_removed: 6.5, crew_bottle_count: r.bottle_count || null, crew_note: 'Cleared and bagged.' }, 'After photo uploaded by crew'), 20000);
    return { status: 'verified', classification: null, ai_error: null, authority_name: route.authority_code ? AUTHORITY_NAMES[route.authority_code] : null, crew_name: crew?.name ?? null };
  }

  async ledger() { const st = await this.s(); return st.ledger.filter((e) => e.user_id === st.session?.userId); }
  async rewards() { return DEMO_REWARDS; }
  async redeem(rewardId: string) {
    const st = await this.s();
    const reward = DEMO_REWARDS.find((r) => r.id === rewardId)!;
    const bal = balanceOf(await this.ledger());
    const check = canRedeem(bal, reward);
    if (!check.ok) throw new Error(check.reason);
    const red: Redemption = { id: `red-${Date.now()}`, user_id: st.session!.userId, reward_id: rewardId, points_spent: reward.cost_points, code: voucherCode(), status: 'issued', created_at: new Date().toISOString() };
    st.redemptions.push(red);
    st.ledger.unshift({ id: red.id, user_id: red.user_id, report_id: null, redemption_id: red.id, reason: 'redemption', points: -reward.cost_points, created_at: red.created_at });
    await this.save();
    return red;
  }
  subscribeMine(onChange: (r: Report) => void) { this.listeners.add(onChange); return () => { this.listeners.delete(onChange); }; }
  setDemoPreset(p: DemoPreset) { this.s().then((st) => { st.preset = p; this.save(); }); }
  getDemoPreset() { return this.state?.preset ?? 'bottles'; }
}

export const backend: Backend = DEMO_MODE ? new DemoBackend() : new LiveBackend();
export { isNetworkError };
