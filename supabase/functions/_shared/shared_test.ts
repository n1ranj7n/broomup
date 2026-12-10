// Run: deno test --config supabase/functions/deno.json --allow-env supabase/functions/_shared/shared_test.ts
import { encodeBase64, mockClassify, sniffMediaType } from './anthropic.ts';
import { verifySignature } from './whatsapp.ts';
import { parseAiResponse } from './core/mod.ts';

function assert(cond: unknown, msg: string) { if (!cond) throw new Error(msg); }

Deno.test('base64 matches btoa for small input and handles large buffers', () => {
  assert(encodeBase64(new TextEncoder().encode('BroomUp')) === btoa('BroomUp'), 'small');
  const big = new Uint8Array(3 * 1024 * 1024).map((_, i) => i % 256);
  assert(encodeBase64(big).length === Math.ceil(big.length / 3) * 4, 'large');
});

Deno.test('media type sniffing', () => {
  assert(sniffMediaType(new Uint8Array([0x89, 0x50, 0x4e, 0x47])) === 'image/png', 'png');
  assert(sniffMediaType(new Uint8Array([0xff, 0xd8, 0xff])) === 'image/jpeg', 'jpeg');
});

Deno.test('mock classifier output passes the strict parser', () => {
  for (const seed of ['a', 'b', 'c', 'd']) assert(parseAiResponse(mockClassify(seed)).ok, seed);
});

Deno.test('webhook signature verification', async () => {
  Deno.env.set('WHATSAPP_APP_SECRET', 'test-secret');
  const body = '{"object":"whatsapp_business_account"}';
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode('test-secret'), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = Array.from(new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(body)))).map((b) => b.toString(16).padStart(2, '0')).join('');
  assert(await verifySignature(body, `sha256=${sig}`), 'valid signature accepted');
  assert(!(await verifySignature(body, `sha256=${'0'.repeat(64)}`)), 'bad signature rejected');
  assert(!(await verifySignature(body, null)), 'missing signature rejected');
  Deno.env.delete('WHATSAPP_APP_SECRET');
  assert(await verifySignature(body, null), 'no secret configured = allowed');
});

import { categoryFromMenu, copy, insideUae, looksArabic, severityWord, typeWord } from './botCopy.ts';

Deno.test('bot copy: A3 variants, language detection, menu mapping', () => {
  assert(copy.A3('en', typeWord('plastic_bottles', 'en'), severityWord(3, 'plastic_bottles', 'en'), 14).includes('about 14 plastic bottles'), 'A3 en with bottles');
  assert(copy.A3('en', 'Litter', 'Minor', 0).includes('No plastic bottles in this one.'), 'A3 en zero bottles variant');
  assert(copy.A3('ar', typeWord('oil_sheen', 'ar'), severityWord(4, 'oil_sheen', 'ar'), 0).includes('تهديد بيئي'), 'A3 ar hazard word');
  assert(looksArabic('مرحبا') && !looksArabic('hello'), 'arabic detection');
  assert(categoryFromMenu('3', 'tar_balls') === 'tar_balls' && categoryFromMenu('3', null) === 'oil_sheen' && categoryFromMenu('9', null) === null, 'menu');
  assert(insideUae(24.1, 53.43) && !insideUae(51.5, -0.1), 'uae bbox');
  assert(copy.A4('en', 'BU-2190', 'Al Dhafra Region Municipality').startsWith('Reported. Your reference is *BU-2190*'), 'A4');
});
