// Thin wrapper over the Meta WhatsApp Cloud API (Graph API). Works with Meta's free test number:
// you can only message numbers added to the test number's allowlist (max 5), and free-form text only
// works inside the 24h customer-service window that opens when that user messages you.
import { env } from './env.ts';

const graph = (path: string) => `https://graph.facebook.com/${env.graphVersion()}/${path}`;

export function whatsappConfigured(): boolean {
  return Boolean(env.whatsappToken() && env.whatsappPhoneNumberId());
}

async function post(body: unknown): Promise<{ ok: boolean; status: number; data: unknown }> {
  if (!whatsappConfigured()) {
    console.log('[whatsapp disabled] would send:', JSON.stringify(body));
    return { ok: false, status: 0, data: 'WHATSAPP_TOKEN / WHATSAPP_PHONE_NUMBER_ID not set' };
  }
  const res = await fetch(graph(`${env.whatsappPhoneNumberId()}/messages`), {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.whatsappToken()}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) console.error('WhatsApp send failed', res.status, JSON.stringify(data));
  return { ok: res.ok, status: res.status, data };
}

export function sendText(to: string, text: string) {
  return post({ messaging_product: 'whatsapp', recipient_type: 'individual', to, type: 'text', text: { preview_url: true, body: text.slice(0, 4096) } });
}

/** For messages outside the 24h window you need a pre-approved template (set WHATSAPP_STATUS_TEMPLATE). */
export function sendTemplate(to: string, name: string, params: string[]) {
  return post({
    messaging_product: 'whatsapp', to, type: 'template',
    template: { name, language: { code: env.templateLang() }, components: params.length ? [{ type: 'body', parameters: params.map((p) => ({ type: 'text', text: p })) }] : [] },
  });
}

export function markRead(messageId: string) {
  return post({ messaging_product: 'whatsapp', status: 'read', message_id: messageId });
}

/** Two-step media download: media id -> short-lived URL -> bytes (both need the bearer token). */
export async function downloadMedia(mediaId: string): Promise<{ bytes: Uint8Array; mimeType: string }> {
  const headers = { Authorization: `Bearer ${env.whatsappToken()}` };
  const metaRes = await fetch(graph(mediaId), { headers });
  if (!metaRes.ok) throw new Error(`media lookup failed: HTTP ${metaRes.status}`);
  const meta = (await metaRes.json()) as { url?: string; mime_type?: string; file_size?: number };
  if (!meta.url) throw new Error('media lookup returned no url');
  if (meta.file_size && meta.file_size > 10 * 1024 * 1024) throw new Error('image too large (max 10 MB)');
  const fileRes = await fetch(meta.url, { headers });
  if (!fileRes.ok) throw new Error(`media download failed: HTTP ${fileRes.status}`);
  return { bytes: new Uint8Array(await fileRes.arrayBuffer()), mimeType: meta.mime_type ?? 'image/jpeg' };
}

/** Validates X-Hub-Signature-256 when WHATSAPP_APP_SECRET is set. Returns true if no secret configured. */
export async function verifySignature(rawBody: string, header: string | null): Promise<boolean> {
  const secret = env.whatsappAppSecret();
  if (!secret) return true;
  if (!header?.startsWith('sha256=')) return false;
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(rawBody)));
  const hex = Array.from(sig).map((b) => b.toString(16).padStart(2, '0')).join('');
  const expected = header.slice(7);
  if (expected.length !== hex.length) return false;
  let diff = 0;
  for (let i = 0; i < hex.length; i++) diff |= hex.charCodeAt(i) ^ expected.charCodeAt(i);
  return diff === 0;
}

// All user-facing bot copy lives in botCopy.ts (from the design system).
