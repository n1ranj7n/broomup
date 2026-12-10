// Meta WhatsApp Cloud API webhook. Flow and copy follow design screen-specs C + design-system.md section 9.
//  GET  : webhook verification (hub.mode=subscribe, hub.verify_token == VERIFY_TOKEN -> echo hub.challenge)
//  POST : inbound messages.
//    photo  -> store in Storage, A1 (ask for location pin; WhatsApp strips photo GPS, we never read it)
//    pin    -> A2 "Checking the photo…", run Claude vision on the draft, A3 (type, severity, bottles; reply 1 / 2)
//    "1"    -> create report (source=whatsapp), route + assign crew, A4 with reference + authority (+ A5 if hazard)
//    "2"    -> A4b type menu -> number -> (oil/tar: size question) -> create report -> A4
//    STATUS [BU-1234], AR / EN, STOP, CANCEL; video/voice -> edge-case copy
// Conversation state lives in public.whatsapp_sessions keyed by phone number.
// Deploy with --no-verify-jwt (Meta cannot send a Supabase JWT).
import { analyzeAndRoute } from '../_shared/analyze.ts';
import { AUTHORITY_NAMES, CATEGORY_LABELS, STATUS_LABELS, STORAGE_BUCKET, isHazard } from '../_shared/core/mod.ts';
import type { AiClassification, Category, ReportStatus, Severity } from '../_shared/core/mod.ts';
import { classifyImage } from '../_shared/anthropic.ts';
import { categoryFromMenu, copy, insideUae, looksArabic, severityWord, typeWord, type Lang } from '../_shared/botCopy.ts';
import { adminClient } from '../_shared/db.ts';
import { env } from '../_shared/env.ts';
import { downloadMedia, markRead, sendText, verifySignature } from '../_shared/whatsapp.ts';
import type { SupabaseClient } from '@supabase/supabase-js';

interface WaMessage {
  id: string;
  from: string;
  type: string;
  text?: { body: string };
  image?: { id: string; caption?: string; mime_type?: string };
  document?: { id: string; caption?: string; mime_type?: string };
  location?: { latitude: number; longitude: number; name?: string; address?: string };
}

const ok = () => new Response('EVENT_RECEIVED', { status: 200 });

Deno.serve(async (req) => {
  const url = new URL(req.url);

  if (req.method === 'GET') {
    const mode = url.searchParams.get('hub.mode');
    const token = url.searchParams.get('hub.verify_token');
    const challenge = url.searchParams.get('hub.challenge');
    if (mode === 'subscribe' && token && token === env.whatsappVerifyToken()) {
      return new Response(challenge ?? '', { status: 200 });
    }
    return new Response('Forbidden', { status: 403 });
  }
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 });

  const raw = await req.text();
  if (!(await verifySignature(raw, req.headers.get('x-hub-signature-256')))) {
    return new Response('Invalid signature', { status: 401 });
  }

  let payload: any;
  try { payload = JSON.parse(raw); } catch { return ok(); }

  const db = adminClient();
  const messages: WaMessage[] = [];
  for (const entry of payload?.entry ?? []) {
    for (const change of entry?.changes ?? []) {
      for (const m of change?.value?.messages ?? []) messages.push(m);
      // change.value.statuses (delivery receipts) are ignored on purpose
    }
  }

  for (const msg of messages) {
    try {
      await handleMessage(db, msg);
    } catch (e) {
      console.error('whatsapp message failed', msg.id, e);
      await sendText(msg.from, copy.error('en')).catch(() => undefined);
    }
  }
  // Always 200 so Meta does not keep retrying; failures are logged and the user is told.
  return ok();
});

async function handleMessage(db: SupabaseClient, msg: WaMessage) {
  // Idempotency: Meta retries deliveries. First writer wins.
  const { error: dupErr } = await db.from('whatsapp_processed_messages').insert({ message_id: msg.id });
  if (dupErr) {
    if (dupErr.code === '23505') return; // already handled
    throw dupErr;
  }
  markRead(msg.id).catch(() => undefined);

  const phone = msg.from;
  const now = new Date().toISOString();
  const { data: existing } = await db.from('whatsapp_sessions').select('*').eq('phone', phone).maybeSingle();
  // Language: detected from the first message, switchable with AR / EN (design spec C.6)
  const firstText = msg.text?.body ?? msg.image?.caption ?? '';
  const lang: Lang = (existing?.lang as Lang) ?? (looksArabic(firstText) ? 'ar' : 'en');
  const session = existing ?? { phone, state: 'idle', lang };
  await db.from('whatsapp_sessions').upsert({ phone, last_inbound_at: now, updated_at: now, state: session.state, lang });
  const save = (patch: Record<string, unknown>) => db.from('whatsapp_sessions').update({ ...patch, updated_at: now }).eq('phone', phone);
  const reply = (text: string) => sendText(phone, text);

  const media = msg.type === 'image' ? msg.image : msg.type === 'document' && msg.document?.mime_type?.startsWith('image/') ? msg.document : null;

  // 1) Photo -> draft, ask for pin (A1)
  if (media) {
    const { bytes, mimeType } = await downloadMedia(media.id);
    const ext = mimeType.includes('png') ? 'png' : mimeType.includes('webp') ? 'webp' : 'jpg';
    const path = `whatsapp/${crypto.randomUUID()}.${ext}`;
    const { error: upErr } = await db.storage.from(STORAGE_BUCKET).upload(path, bytes, { contentType: mimeType, upsert: false });
    if (upErr) throw new Error(`storage upload failed: ${upErr.message}`);
    const publicUrl = db.storage.from(STORAGE_BUCKET).getPublicUrl(path).data.publicUrl;
    await save({
      state: 'awaiting_location', pending_photo_path: path, pending_photo_url: publicUrl,
      pending_caption: media.caption?.slice(0, 500) ?? null, draft_ai: null, draft_lat: null, draft_lng: null, opted_out: false,
    });
    await reply(copy.A1(lang));
    return;
  }

  // 2) Pin -> AI check on the draft (A2, A3)
  if (msg.type === 'location' && msg.location) {
    if (!session.pending_photo_path) {
      await reply(copy.needPhotoFirst(lang));
      return;
    }
    const { latitude: lat, longitude: lng, name, address } = msg.location;
    if (!insideUae(lat, lng)) {
      await reply(copy.pinOutside(lang));
      return;
    }
    await reply(copy.A2(lang));
    const { data: file } = await db.storage.from(STORAGE_BUCKET).download(session.pending_photo_path);
    const bytes = file ? new Uint8Array(await file.arrayBuffer()) : null;
    const ai = bytes ? await classifyImage(bytes, [name, address, session.pending_caption].filter(Boolean).join('. ') || 'UAE beach', session.pending_photo_path) : null;
    const label = [name, address].filter(Boolean).join(', ') || null;

    if (ai?.ok && ai.data.confidence < 0.3) {
      // unclear photo: keep the pin, ask for a better photo
      await save({ state: 'idle', pending_photo_path: null, pending_photo_url: null, draft_ai: null });
      await reply(copy.unclear(lang));
      return;
    }
    if (!ai?.ok) {
      // AI down: still file the report so a person reviews it (never lose a citizen report)
      await save({ draft_lat: lat, draft_lng: lng, draft_location_label: label });
      const created = await createReport(db, { ...session, draft_lat: lat, draft_lng: lng, draft_location_label: label }, phone, null, null, {});
      await reply(copy.A4(lang, created.ref, created.authority ?? (lang === 'ar' ? 'فريقنا' : 'our team')));
      return;
    }
    await save({ state: 'awaiting_confirm', draft_lat: lat, draft_lng: lng, draft_location_label: label, draft_ai: ai.data, draft_model: ai.model });
    const c = ai.data;
    await reply(copy.A3(lang, typeWord(c.category, lang), severityWord(c.severity, c.category, lang), c.bottle_count));
    return;
  }

  if (msg.type === 'text' && msg.text) {
    const text = msg.text.body.trim();
    const upper = text.toUpperCase();

    if (upper === 'AR' || upper === 'EN') {
      const next: Lang = upper === 'AR' ? 'ar' : 'en';
      await save({ lang: next });
      await reply(copy.langSwitched(next));
      return;
    }
    if (upper === 'STOP') {
      await save({ opted_out: true });
      await reply(copy.stop(lang));
      return;
    }
    if (upper === 'CANCEL') {
      await save({ state: 'idle', pending_photo_path: null, pending_photo_url: null, pending_caption: null, draft_ai: null });
      await reply(copy.A0(lang));
      return;
    }
    if (upper.startsWith('STATUS')) {
      const ref = upper.match(/BU-\d{4,}/)?.[0];
      // Privacy: only the phone that filed a report can query it.
      const query = db.from('reports').select('ref_code, status, category, authority_code').eq('reporter_phone', phone);
      const { data } = ref ? await query.eq('ref_code', ref).maybeSingle() : await query.order('created_at', { ascending: false }).limit(1).maybeSingle();
      if (!data) {
        await reply(lang === 'ar' ? 'لا توجد بلاغات لهذا الرقم.' : 'No reports found for this number.');
        return;
      }
      const owner = data.authority_code ? AUTHORITY_NAMES[data.authority_code as keyof typeof AUTHORITY_NAMES] : '-';
      const cat = data.category ? CATEGORY_LABELS[data.category as Category][lang] : '-';
      await reply(`*${data.ref_code}*: ${STATUS_LABELS[data.status as ReportStatus][lang]}. ${cat}. ${owner}.`);
      return;
    }

    const draft = session.draft_ai as AiClassification | null;
    // 3) "1" confirms the AI result -> create report (A4, A5)
    if (session.state === 'awaiting_confirm' && draft && text === '1') {
      const created = await createReport(db, session, phone, draft, session.draft_model ?? 'unknown', {});
      await reply(copy.A4(lang, created.ref, created.authority ?? (lang === 'ar' ? 'فريقنا' : 'our team')));
      if (isHazard(created.category, created.severity)) await reply(copy.A5(lang));
      return;
    }
    // "2" -> type menu (A4b)
    if (session.state === 'awaiting_confirm' && text === '2') {
      await save({ state: 'awaiting_type' });
      await reply(copy.A4b(lang));
      return;
    }
    if (session.state === 'awaiting_type') {
      const cat = categoryFromMenu(text, draft?.category ?? null);
      if (!cat) { await reply(copy.A4b(lang)); return; }
      if (cat === 'oil_sheen' || cat === 'tar_balls') {
        await save({ state: 'awaiting_size', draft_ai: { ...(draft ?? {}), category: cat } });
        await reply(copy.A4size(lang));
        return;
      }
      const created = await createReport(db, session, phone, draft, session.draft_model ?? 'unknown', { category: cat });
      await reply(copy.A4(lang, created.ref, created.authority ?? (lang === 'ar' ? 'فريقنا' : 'our team')));
      return;
    }
    if (session.state === 'awaiting_size' && (text === '1' || text === '2')) {
      const cat = ((draft?.category as Category) ?? 'oil_sheen');
      const severity = (text === '1' ? 2 : 4) as Severity;
      const created = await createReport(db, session, phone, draft, session.draft_model ?? 'unknown', { category: cat, severity });
      await reply(copy.A4(lang, created.ref, created.authority ?? (lang === 'ar' ? 'فريقنا' : 'our team')));
      await reply(copy.A5(lang));
      return;
    }
    if (session.state === 'awaiting_location') { await reply(copy.A1(lang)); return; }
    if (session.state === 'awaiting_confirm' && draft) {
      await reply(copy.A3(lang, typeWord(draft.category, lang), severityWord(draft.severity, draft.category, lang), draft.bottle_count));
      return;
    }
    await reply(copy.A0(lang));
    return;
  }

  // audio, video, stickers, etc.
  await reply(copy.videoOrVoice(lang));
}

/** Inserts the WhatsApp report from the session draft, then routes it. Resets the session. */
async function createReport(
  db: SupabaseClient,
  session: Record<string, any>,
  phone: string,
  draft: AiClassification | null,
  model: string | null,
  overrides: { category?: Category; severity?: Severity },
): Promise<{ ref: string; authority: string | null; category: Category | null; severity: number | null }> {
  const { data: report, error } = await db.from('reports').insert({
    source: 'whatsapp',
    reporter_phone: phone,
    lat: session.draft_lat,
    lng: session.draft_lng,
    location_accuracy_m: null, // pin dropped in chat: accuracy unknown
    location_label: session.draft_location_label,
    photo_before_path: session.pending_photo_path,
    photo_before_url: session.pending_photo_url,
    note: session.pending_caption,
  }).select('id, ref_code').single();
  if (error || !report) throw new Error(`report insert failed: ${error?.message}`);

  await db.from('whatsapp_sessions').update({
    state: 'idle', pending_photo_path: null, pending_photo_url: null, pending_caption: null,
    draft_ai: null, draft_lat: null, draft_lng: null, draft_location_label: null, last_report_id: report.id, updated_at: new Date().toISOString(),
  }).eq('phone', phone);

  const hasOverrides = Object.keys(overrides).length > 0;
  const out = draft
    ? await analyzeAndRoute(db, report.id, { preset: { classification: draft, model: model ?? 'unknown' }, reporterConfirmed: true, overrides: hasOverrides ? overrides : undefined })
    : await analyzeAndRoute(db, report.id, hasOverrides ? { overrides, reporterConfirmed: true } : {}); // no draft: run AI now (or flag for review)
  await db.from('report_events').insert({ report_id: report.id, event_type: 'whatsapp_sent', note: 'A4 confirmation sent to reporter' });
  const finalCat = (overrides.category ?? out.classification?.category ?? null) as Category | null;
  return { ref: report.ref_code, authority: out.authority_name, category: finalCat, severity: overrides.severity ?? out.classification?.severity ?? null };
}
