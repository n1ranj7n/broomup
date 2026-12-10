import type { SupabaseClient } from '@supabase/supabase-js';
import { AI_CONFIDENCE_THRESHOLD, AUTHORITY_NAMES, CATEGORY_LABELS, STORAGE_BUCKET, routeReport } from './core/mod.ts';
import type { AiClassification, Category, Crew, ReportStatus, RoutingResult, RoutingRule } from './core/mod.ts';
import { classifyImage } from './anthropic.ts';

export interface AnalyzeOptions {
  /** Skip the AI call and re-route using these values (reporter confirm/edit step, or staff correction). */
  overrides?: Partial<Pick<AiClassification, 'category' | 'severity' | 'bottle_count'>>;
  reporterConfirmed?: boolean;
  skipAi?: boolean;
  /** An AI result obtained earlier (WhatsApp draft): applied as the classification without a new AI call. */
  preset?: { classification: AiClassification; model: string };
}

export interface AnalyzeOutcome {
  report_id: string;
  ref_code: string;
  status: ReportStatus;
  classification: AiClassification | null;
  routing: RoutingResult | null;
  ai_error: string | null;
  authority_name: string | null;
  crew_name: string | null;
}

async function downloadPhoto(db: SupabaseClient, path: string): Promise<Uint8Array> {
  const { data, error } = await db.storage.from(STORAGE_BUCKET).download(path);
  if (error || !data) throw new Error(`photo download failed: ${error?.message ?? 'no data'}`);
  return new Uint8Array(await data.arrayBuffer());
}

/**
 * The core pipeline: AI classify -> validate -> route by rules -> pick crew -> update report -> timeline events.
 * Shared by analyze-report (app) and whatsapp-webhook. Uses the service-role client; callers check permissions.
 * Never throws for AI failures: the report stays "reported" with needs_review=true so a human can triage it.
 */
export async function analyzeAndRoute(db: SupabaseClient, reportId: string, opts: AnalyzeOptions = {}): Promise<AnalyzeOutcome> {
  const { data: report, error } = await db.from('reports').select('*').eq('id', reportId).single();
  if (error || !report) throw new Error(`report not found: ${reportId}`);

  let classification: AiClassification | null = null;
  let aiError: string | null = null;
  const update: Record<string, unknown> = {};

  if (opts.preset) {
    classification = opts.preset.classification;
    update.ai_model = opts.preset.model;
    Object.assign(update, {
      category: classification.category,
      severity: classification.severity,
      bottle_count: classification.bottle_count,
      estimated_volume: classification.estimated_volume,
      ai_confidence: classification.confidence,
      ai_description: classification.description,
      ai_recommended_authority: classification.recommended_authority,
    });
  } else if (!opts.skipAi && !opts.overrides) {
    if (!report.photo_before_path) {
      aiError = 'no photo attached';
    } else {
      const bytes = await downloadPhoto(db, report.photo_before_path);
      const ctx = [report.location_label, report.note ? `Reporter note: ${report.note}` : null, `Approx location ${report.lat.toFixed(3)}, ${report.lng.toFixed(3)} (UAE)`]
        .filter(Boolean).join('. ');
      const res = await classifyImage(bytes, ctx, report.id);
      update.ai_model = res.model;
      update.ai_raw = res.raw;
      if (res.ok) {
        classification = res.data;
        Object.assign(update, {
          category: res.data.category,
          severity: res.data.severity,
          bottle_count: res.data.bottle_count,
          estimated_volume: res.data.estimated_volume,
          ai_confidence: res.data.confidence,
          ai_description: res.data.description,
          ai_recommended_authority: res.data.recommended_authority,
        });
      } else {
        aiError = res.error;
      }
    }
  }

  if (opts.overrides) {
    Object.assign(update, opts.overrides);
  }
  if (opts.reporterConfirmed) update.reporter_confirmed = true;

  const category = (update.category ?? report.category) as Category | null;
  const severity = (update.severity ?? report.severity ?? 1) as number;
  const confidence = (update.ai_confidence ?? report.ai_confidence ?? 0) as number;
  const confirmed = Boolean(update.reporter_confirmed ?? report.reporter_confirmed);

  let routing: RoutingResult | null = null;
  let crewName: string | null = null;
  let nextStatus: ReportStatus = report.status;

  if (aiError && !category) {
    update.needs_review = true;
  } else if (category) {
    const [{ data: rules }, { data: crews }] = await Promise.all([
      db.from('routing_rules').select('*'),
      db.from('crews').select('*').eq('active', true),
    ]);
    routing = routeReport((rules ?? []) as RoutingRule[], (crews ?? []) as Crew[], { category, severity, lat: report.lat, lng: report.lng, region: report.region });
    crewName = (crews ?? []).find((c: Crew) => c.id === routing!.crew_id)?.name ?? null;

    const trusted = category !== 'none' && (confidence >= AI_CONFIDENCE_THRESHOLD || confirmed);
    update.needs_review = !trusted;
    update.authority_code = routing.authority_code;
    update.escalated_to = routing.escalated_to;

    // Only move forward automatically; never reopen cleared/rejected reports.
    if (['reported', 'verified', 'assigned'].includes(report.status)) {
      if (!trusted) {
        nextStatus = 'reported';
        update.assigned_crew_id = null;
      } else if (routing.crew_id) {
        nextStatus = 'assigned';
        update.assigned_crew_id = routing.crew_id;
      } else {
        nextStatus = 'verified';
      }
      if (nextStatus !== report.status) {
        update.status = nextStatus;
        update.status_note = routing.authority_code
          ? `Routed to ${AUTHORITY_NAMES[routing.authority_code]}${crewName ? `, crew: ${crewName}` : ''}`
          : 'No routing rule matched, needs manual triage';
      }
    }
  }

  const { error: upErr } = await db.from('reports').update(update).eq('id', reportId);
  if (upErr) throw new Error(`report update failed: ${upErr.message}`);

  const events: Array<Record<string, unknown>> = [];
  if (classification) {
    events.push({ report_id: reportId, event_type: 'ai_classified', note: `AI: ${CATEGORY_LABELS[classification.category].en}, severity ${classification.severity}/5, ${Math.round(classification.confidence * 100)}% confidence` });
  } else if (aiError) {
    events.push({ report_id: reportId, event_type: 'ai_classified', note: `AI unavailable (${aiError.slice(0, 120)}), queued for human review` });
  }
  if (opts.overrides) {
    events.push({ report_id: reportId, event_type: 'reporter_confirmed', note: `Confirmed as ${category ? CATEGORY_LABELS[category].en : 'unknown'}, severity ${severity}` });
  }
  if (routing && nextStatus === report.status && routing.authority_code) {
    events.push({ report_id: reportId, event_type: 'routed', note: `Suggested owner: ${AUTHORITY_NAMES[routing.authority_code]}` });
  }
  if (events.length) await db.from('report_events').insert(events);

  return {
    report_id: reportId,
    ref_code: report.ref_code,
    status: nextStatus,
    classification: classification ?? (category ? {
      category, severity: severity as AiClassification['severity'], bottle_count: (update.bottle_count ?? report.bottle_count ?? 0) as number,
      estimated_volume: report.estimated_volume, confidence, description: report.ai_description ?? '', recommended_authority: report.ai_recommended_authority ?? 'unknown',
    } : null),
    routing,
    ai_error: aiError,
    authority_name: routing?.authority_code ? AUTHORITY_NAMES[routing.authority_code] : null,
    crew_name: crewName,
  };
}
