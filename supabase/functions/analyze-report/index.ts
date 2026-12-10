// POST /functions/v1/analyze-report
// Body: { report_id: string, mode?: 'analyze' | 'confirm', category?, severity?, bottle_count?, note? }
//  - analyze (default): called by the app right after the photo upload + report insert.
//    Runs Claude vision, validates JSON with zod, routes by rules, assigns a crew, logs events.
//  - confirm: the reporter's human-confirm step. Applies their edits (if any), marks reporter_confirmed, re-routes.
// Auth: the caller must be the report's reporter or staff. Uses the service role internally.
import { z } from 'zod';
import { CATEGORIES } from '../_shared/core/mod.ts';
import { analyzeAndRoute } from '../_shared/analyze.ts';
import { adminClient, getCaller } from '../_shared/db.ts';
import { json, preflight } from '../_shared/http.ts';

const Body = z.object({
  report_id: z.string().uuid(),
  mode: z.enum(['analyze', 'confirm']).default('analyze'),
  category: z.enum(CATEGORIES).optional(),
  severity: z.number().int().min(1).max(5).optional(),
  bottle_count: z.number().int().min(0).max(100000).optional(),
  note: z.string().max(500).optional(),
});

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);

  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ error: 'invalid body', issues: parsed.error.issues }, 400);
  const body = parsed.data;

  const db = adminClient();
  const caller = await getCaller(req, db);
  if (!caller) return json({ error: 'sign in required' }, 401);

  const { data: report } = await db.from('reports').select('id, reporter_id, status').eq('id', body.report_id).maybeSingle();
  if (!report) return json({ error: 'report not found' }, 404);
  const isReporter = report.reporter_id === caller.userId;
  if (!isReporter && !caller.isStaff) return json({ error: 'not allowed' }, 403);

  try {
    if (body.mode === 'confirm') {
      if (!isReporter && !caller.isStaff) return json({ error: 'only the reporter can confirm' }, 403);
      const overrides: Record<string, number | string> = {};
      if (body.category) overrides.category = body.category;
      if (body.severity) overrides.severity = body.severity;
      if (body.bottle_count != null) overrides.bottle_count = body.bottle_count;
      const out = await analyzeAndRoute(db, body.report_id, { overrides, reporterConfirmed: isReporter, skipAi: true });
      if (body.note) await db.from('reports').update({ note: body.note }).eq('id', body.report_id);
      return json(out);
    }
    const out = await analyzeAndRoute(db, body.report_id);
    return json(out);
  } catch (e) {
    console.error('analyze-report failed', e);
    return json({ error: (e as Error).message }, 500);
  }
});
