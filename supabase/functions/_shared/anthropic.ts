import { AI_SYSTEM_PROMPT, AI_TOOL_NAME, AI_TOOL_SCHEMA, parseAiResponse } from './core/mod.ts';
import type { AiClassification } from './core/mod.ts';
import { env } from './env.ts';

export type ClassifyResult =
  | { ok: true; data: AiClassification; model: string; raw: unknown }
  | { ok: false; error: string; model: string; raw: unknown };

/** Chunked base64 (avoids call-stack limits on multi-MB photos, no extra dependency). */
export function encodeBase64(bytes: Uint8Array): string {
  let bin = '';
  const CHUNK = 0x8000;
  for (let i = 0; i < bytes.length; i += CHUNK) bin += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  return btoa(bin);
}

export function sniffMediaType(bytes: Uint8Array): 'image/jpeg' | 'image/png' | 'image/webp' | 'image/gif' {
  if (bytes[0] === 0x89 && bytes[1] === 0x50) return 'image/png';
  if (bytes[0] === 0x47 && bytes[1] === 0x49) return 'image/gif';
  if (bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) return 'image/webp';
  return 'image/jpeg';
}

/** Deterministic stand-in used when ANTHROPIC_API_KEY is not set (or AI_MOCK=true). Clearly labelled. */
export function mockClassify(seed: string): AiClassification {
  const presets: AiClassification[] = [
    { category: 'plastic_bottles', severity: 3, bottle_count: 14, estimated_volume: 'about 2 bags', confidence: 0.9, description: 'MOCK AI: plastic bottles along the tide line.', recommended_authority: 'ADRM' },
    { category: 'oil_sheen', severity: 4, bottle_count: 0, estimated_volume: 'sheen ~20 m2', confidence: 0.82, description: 'MOCK AI: rainbow sheen at the water line.', recommended_authority: 'EAD' },
    { category: 'general_litter', severity: 2, bottle_count: 3, estimated_volume: 'about 1 bag', confidence: 0.87, description: 'MOCK AI: mixed picnic litter.', recommended_authority: 'TADWEER' },
  ];
  let h = 0;
  for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return presets[h % presets.length];
}

async function callOnce(body: unknown, signal: AbortSignal): Promise<Response> {
  return await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    signal,
    headers: {
      'content-type': 'application/json',
      'x-api-key': env.anthropicKey(),
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify(body),
  });
}

/** Sends the photo to Claude vision with a forced tool call, then validates the result with zod. */
export async function classifyImage(bytes: Uint8Array, context: string, seed: string): Promise<ClassifyResult> {
  if (env.aiMock()) {
    return { ok: true, data: mockClassify(seed), model: 'mock', raw: { mock: true } };
  }
  const model = env.anthropicModel();
  const body = {
    model,
    max_tokens: 500,
    system: AI_SYSTEM_PROMPT,
    tools: [AI_TOOL_SCHEMA],
    tool_choice: { type: 'tool', name: AI_TOOL_NAME },
    messages: [
      {
        role: 'user',
        content: [
          { type: 'image', source: { type: 'base64', media_type: sniffMediaType(bytes), data: encodeBase64(bytes) } },
          { type: 'text', text: `Classify this beach/coast photo. Context: ${context}`.slice(0, 1000) },
        ],
      },
    ],
  };

  let lastError = 'unknown error';
  for (let attempt = 0; attempt < 2; attempt++) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 25_000);
    try {
      const res = await callOnce(body, ctrl.signal);
      const raw = await res.json().catch(() => null);
      if (res.ok) {
        const parsed = parseAiResponse(raw);
        return parsed.ok ? { ok: true, data: parsed.data, model, raw } : { ok: false, error: parsed.error, model, raw };
      }
      lastError = `Anthropic HTTP ${res.status}: ${JSON.stringify(raw)?.slice(0, 300)}`;
      if (![429, 500, 502, 503, 529].includes(res.status)) break; // only retry transient errors
      await new Promise((r) => setTimeout(r, 1200));
    } catch (e) {
      lastError = (e as Error).name === 'AbortError' ? 'Anthropic request timed out' : (e as Error).message;
    } finally {
      clearTimeout(timer);
    }
  }
  return { ok: false, error: lastError, model, raw: null };
}
