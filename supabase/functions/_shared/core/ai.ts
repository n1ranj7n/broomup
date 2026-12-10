// GENERATED from packages/shared/src/ai.ts by scripts/sync-shared-to-functions.mjs. Do not edit.
import { z } from 'zod';
import { AUTHORITY_CODES, CATEGORIES } from './types.ts';
import type { AiClassification, AuthorityCode, Category, Severity } from './types.ts';

// ---------------------------------------------------------------------------
// Prompt + tool definition sent to Claude (used by supabase/functions/analyze-report)
// ---------------------------------------------------------------------------

export const AI_SYSTEM_PROMPT = `You triage citizen photos of UAE beaches and coastline for pollution.
Classify the single most important pollution type visible and rate severity.
Categories: oil_sheen (rainbow/dark film on water or wet sand), tar_balls (dark sticky lumps on sand),
plastic_bottles (bottles are the dominant item), general_litter (mixed small litter, cans, wrappers, cigarette butts),
dumped_waste (bags, construction debris, large dumped piles), fishing_gear (nets, ropes, traps),
other (pollution that fits none of the above, e.g. dead animal, foam), none (no pollution visible or not a beach/sea photo).
Severity 1-5: 1 = a few items, 2 = small patch, 3 = clearly needs a cleanup visit, 4 = large area or hazardous (oil, sharp waste),
5 = major incident (spill, wildlife affected, area should be closed).
bottle_count: count visible plastic bottles (0 if none). estimated_volume: short free text like "about 2 bags" or "sheen ~10 m2".
recommended_authority: EAD for oil, tar, fishing gear or wildlife in Abu Dhabi; TADWEER for litter/dumping in Abu Dhabi city;
ADRM for beach litter in Al Dhafra (Al Mirfa, Ruwais, islands); DM for anything in Dubai; COAST_GUARD for offshore oil or vessels; unknown otherwise.
Be conservative: if unsure, lower the confidence rather than guessing. Never invent details you cannot see.`;

export const AI_TOOL_NAME = 'record_pollution_classification';

export const AI_TOOL_SCHEMA = {
  name: AI_TOOL_NAME,
  description: 'Record the pollution classification for the photo.',
  input_schema: {
    type: 'object',
    properties: {
      category: { type: 'string', enum: [...CATEGORIES] },
      severity: { type: 'integer', minimum: 1, maximum: 5 },
      bottle_count: { type: 'integer', minimum: 0 },
      estimated_volume: { type: ['string', 'null'] },
      confidence: { type: 'number', minimum: 0, maximum: 1 },
      description: { type: 'string', description: 'One short sentence, max 200 characters.' },
      recommended_authority: { type: 'string', enum: [...AUTHORITY_CODES, 'unknown'] },
    },
    required: ['category', 'severity', 'bottle_count', 'confidence', 'description', 'recommended_authority'],
  },
} as const;

// ---------------------------------------------------------------------------
// Lenient normalisation, then strict zod validation
// ---------------------------------------------------------------------------

const CATEGORY_SYNONYMS: Record<string, Category> = {
  oil: 'oil_sheen', oil_spill: 'oil_sheen', sheen: 'oil_sheen', oil_slick: 'oil_sheen', slick: 'oil_sheen',
  tar: 'tar_balls', tarball: 'tar_balls', tarballs: 'tar_balls', tar_ball: 'tar_balls',
  bottles: 'plastic_bottles', plastic_bottle: 'plastic_bottles', bottle: 'plastic_bottles', plastic: 'plastic_bottles',
  litter: 'general_litter', trash: 'general_litter', garbage: 'general_litter', rubbish: 'general_litter',
  dumping: 'dumped_waste', illegal_dumping: 'dumped_waste', dumped: 'dumped_waste', waste: 'dumped_waste',
  nets: 'fishing_gear', net: 'fishing_gear', ghost_net: 'fishing_gear', fishing_net: 'fishing_gear', fishing_nets: 'fishing_gear',
  no_pollution: 'none', clean: 'none', nothing: 'none',
};

const AUTHORITY_SYNONYMS: Array<[RegExp, AuthorityCode]> = [
  [/^ead$|environment agency/i, 'EAD'],
  [/tadweer|waste management centre/i, 'TADWEER'],
  [/^dm$|dubai municipality/i, 'DM'],
  [/^adrm$|dhafra/i, 'ADRM'],
  [/coast\s*_?guard/i, 'COAST_GUARD'],
];

function normCategory(v: unknown): unknown {
  if (typeof v !== 'string') return v;
  const k = v.trim().toLowerCase().replace(/[\s-]+/g, '_');
  if ((CATEGORIES as readonly string[]).includes(k)) return k;
  return CATEGORY_SYNONYMS[k] ?? k;
}

function normAuthority(v: unknown): unknown {
  if (v == null || v === '') return 'unknown';
  if (typeof v !== 'string') return v;
  const t = v.trim();
  const upper = t.toUpperCase().replace(/[\s-]+/g, '_');
  if ((AUTHORITY_CODES as readonly string[]).includes(upper)) return upper;
  for (const [re, code] of AUTHORITY_SYNONYMS) if (re.test(t)) return code;
  return 'unknown';
}

function normConfidence(v: unknown): unknown {
  let n = typeof v === 'string' ? parseFloat(v.replace('%', '')) : v;
  if (typeof n !== 'number' || !Number.isFinite(n)) return n;
  if (n > 1 && n <= 100) n = n / 100; // "85" or "85%" -> 0.85
  return n;
}

function normSeverity(v: unknown): unknown {
  const n = typeof v === 'string' ? parseFloat(v) : v;
  if (typeof n !== 'number' || !Number.isFinite(n)) return v;
  return Math.min(5, Math.max(1, Math.round(n)));
}

function normCount(v: unknown): unknown {
  if (v == null || v === '') return 0;
  const n = typeof v === 'string' ? parseInt(v, 10) : v;
  if (typeof n !== 'number' || !Number.isFinite(n)) return v;
  return Math.max(0, Math.round(n));
}

export const AiClassificationSchema = z
  .object({
    category: z.preprocess(normCategory, z.enum(CATEGORIES)),
    severity: z.preprocess(normSeverity, z.number().int().min(1).max(5)),
    bottle_count: z.preprocess(normCount, z.number().int().min(0).max(100000)),
    estimated_volume: z.preprocess(
      (v) => (v == null || v === '' ? null : String(v).slice(0, 80)),
      z.string().nullable(),
    ),
    confidence: z.preprocess(normConfidence, z.number().min(0).max(1)),
    description: z.preprocess((v) => (typeof v === 'string' ? v.trim().slice(0, 280) : v), z.string().min(1)),
    recommended_authority: z.preprocess(normAuthority, z.enum([...AUTHORITY_CODES, 'unknown'])),
  })
  .transform((d): AiClassification => ({
    ...d,
    // "none" means no pollution: severity is meaningless, pin it to 1 and zero the bottles.
    severity: (d.category === 'none' ? 1 : d.severity) as Severity,
    bottle_count: d.category === 'none' ? 0 : d.bottle_count,
  }));

export type ParseResult = { ok: true; data: AiClassification } | { ok: false; error: string };

/** Pulls the first balanced JSON object out of free text (handles ```json fences and prose around it). */
export function extractJsonObject(text: string): unknown | null {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const source = fenced ? fenced[1] : text;
  const start = source.indexOf('{');
  if (start < 0) return null;
  let depth = 0, inStr = false, esc = false;
  for (let i = start; i < source.length; i++) {
    const c = source[i];
    if (inStr) {
      if (esc) esc = false;
      else if (c === '\\') esc = true;
      else if (c === '"') inStr = false;
      continue;
    }
    if (c === '"') inStr = true;
    else if (c === '{') depth++;
    else if (c === '}' && --depth === 0) {
      try { return JSON.parse(source.slice(start, i + 1)); } catch { return null; }
    }
  }
  return null;
}

/**
 * Accepts: a raw Anthropic Messages API response (tool_use or text blocks), a JSON string,
 * free text containing JSON, or an already-parsed object. Never throws.
 */
export function parseAiResponse(input: unknown): ParseResult {
  let candidate: unknown = input;
  try {
    if (candidate && typeof candidate === 'object' && Array.isArray((candidate as any).content)) {
      const blocks = (candidate as any).content as any[];
      const tool = blocks.find((b) => b?.type === 'tool_use' && b.input);
      if (tool) candidate = tool.input;
      else candidate = blocks.filter((b) => b?.type === 'text').map((b) => b.text).join('\n');
    }
    if (typeof candidate === 'string') {
      const obj = extractJsonObject(candidate);
      if (obj == null) return { ok: false, error: 'No JSON object found in model output' };
      candidate = obj;
    }
    if (!candidate || typeof candidate !== 'object') return { ok: false, error: 'Model output is not an object' };
    const parsed = AiClassificationSchema.safeParse(candidate);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues.map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`).join('; ') };
    }
    return { ok: true, data: parsed.data };
  } catch (e) {
    return { ok: false, error: `Parser crashed: ${(e as Error).message}` };
  }
}
