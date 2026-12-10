// POST /functions/v1/notify-whatsapp
// Body: { type: 'status' | 'crew_dispatch', report_id: string }
//  - status: tells a WhatsApp reporter their report changed status, using design copy B1/B2/B3/B5 in their language.
//  - crew_dispatch: sends the assigned crew a job card with a Google Maps directions link.
// Callers: the DB trigger public.notify_whatsapp_on_change (header x-notify-secret = NOTIFY_SECRET),
//          or a signed-in staff user from the dashboard (Authorization: Bearer <user JWT>).
// Deploy with --no-verify-jwt (the trigger authenticates with the shared secret instead).
import { z } from 'zod';
import { AUTHORITY_NAMES, CATEGORY_LABELS, REJECT_REASON_LABELS, directionsUrl } from '../_shared/core/mod.ts';
import type { AuthorityCode, Category } from '../_shared/core/mod.ts';
import { adminClient, getCaller } from '../_shared/db.ts';
import { env } from '../_shared/env.ts';
import { json, preflight } from '../_shared/http.ts';
import { sendTemplate, sendText } from '../_shared/whatsapp.ts';
import { copy, type Lang } from '../_shared/botCopy.ts';

const Body = z.object({ type: z.enum(['status', 'crew_dispatch']), report_id: z.string().uuid() });
const WINDOW_MS = 24 * 3600 * 1000;

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);

  const db = adminClient();
  const secretOk = env.notifySecret() !== '' && req.headers.get('x-notify-secret') === env.notifySecret();
  if (!secretOk) {
    const caller = await getCaller(req, db);
    if (!caller?.isStaff) return json({ error: 'not allowed' }, 403);
  }

  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ error: 'invalid body' }, 400);
  const { type, report_id } = parsed.data;

  const { data: r } = await db
    .from('reports')
    .select('id, ref_code, status, category, severity, bottle_count, lat, lng, location_label, reporter_phone, authority_code, assigned_crew_id, photo_before_url, photo_after_url, status_reason')
    .eq('id', report_id)
    .single();
  if (!r) return json({ error: 'report not found' }, 404);

  const cat = r.category ? CATEGORY_LABELS[r.category as Category].en : 'Pollution';
  const owner = r.authority_code ? AUTHORITY_NAMES[r.authority_code as AuthorityCode] : 'our team';

  if (type === 'crew_dispatch') {
    if (!r.assigned_crew_id) return json({ error: 'no crew assigned' }, 400);
    const { data: crew } = await db.from('crews').select('name, whatsapp_phone').eq('id', r.assigned_crew_id).single();
    if (!crew?.whatsapp_phone) return json({ error: 'crew has no WhatsApp number' }, 400);
    const text = [
      `BroomUp job ${r.ref_code} for ${crew.name}`,
      `${cat}, severity ${r.severity ?? '?'}/5${r.bottle_count ? `, ~${r.bottle_count} bottles` : ''}`,
      r.location_label ? `Where: ${r.location_label}` : null,
      `Navigate: ${directionsUrl(r.lat, r.lng)}`,
      r.photo_before_url?.startsWith('http') ? `Photo: ${r.photo_before_url}` : null,
      'Mark it cleared in the dashboard with an after photo when done.',
    ].filter(Boolean).join('\n');
    const res = await sendText(crew.whatsapp_phone, text);
    await db.from('report_events').insert({ report_id, event_type: 'crew_dispatched', note: res.ok ? `Job sent to ${crew.name} on WhatsApp` : `WhatsApp to crew failed (${res.status})` });
    return json({ sent: res.ok, detail: res.data });
  }

  // status update to the WhatsApp reporter (design B1, B2, B3, B5). B4 (points) needs an account: app users only.
  if (!r.reporter_phone) return json({ error: 'not a WhatsApp report' }, 400);
  const { data: sess } = await db.from('whatsapp_sessions').select('lang, opted_out, last_inbound_at').eq('phone', r.reporter_phone).maybeSingle();
  if (sess?.opted_out) return json({ sent: false, reason: 'reporter replied STOP' });
  const lang: Lang = (sess?.lang as Lang) ?? 'en';
  const place = r.location_label ?? (lang === 'ar' ? 'الموقع' : 'the reported spot');
  const base = env.publicStatusBaseUrl();
  const link = base ? `${base.replace(/\/$/, '')}/r/${r.ref_code}` : (r.photo_after_url?.startsWith('http') ? r.photo_after_url : null);
  const reasonText = r.status_reason ? (REJECT_REASON_LABELS as any)[r.status_reason]?.[lang] ?? r.status_reason : (lang === 'ar' ? 'لم نتمكن من التحقق منه' : 'it could not be verified');
  const byStatus: Record<string, string | null> = {
    reported: null,
    verified: copy.B1(lang, r.ref_code),
    assigned: copy.B2(lang, r.ref_code, owner),
    cleared: copy.B3(lang, r.ref_code, place, link),
    rejected: copy.B5(lang, r.ref_code, reasonText),
  };
  const text = byStatus[r.status];
  if (!text) return json({ sent: false, reason: `no message for status ${r.status}` });

  const inWindow = sess?.last_inbound_at && Date.now() - Date.parse(sess.last_inbound_at) < WINDOW_MS;

  let res;
  if (!inWindow && env.statusTemplate()) {
    res = await sendTemplate(r.reporter_phone, env.statusTemplate(), [r.ref_code, r.status]);
  } else {
    // Outside the 24h window without a template, Meta will reject this; we still try and log the result.
    res = await sendText(r.reporter_phone, text);
  }
  await db.from('report_events').insert({ report_id, event_type: 'whatsapp_sent', note: res.ok ? `Status "${r.status}" sent on WhatsApp` : `WhatsApp status message failed (${res.status}${inWindow ? '' : ', outside 24h window'})` });
  return json({ sent: res.ok, in_window: Boolean(inWindow), detail: res.data });
});
