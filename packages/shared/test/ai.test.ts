import { describe, expect, it } from 'vitest';
import { extractJsonObject, parseAiResponse } from '../src/ai';

const good = {
  category: 'plastic_bottles', severity: 3, bottle_count: 12, estimated_volume: 'about 2 bags',
  confidence: 0.9, description: 'Bottles along the tide line.', recommended_authority: 'ADRM',
};

describe('parseAiResponse', () => {
  it('accepts a valid object', () => {
    const r = parseAiResponse(good);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.data).toEqual(good);
  });

  it('reads tool_use input from a raw Anthropic Messages response', () => {
    const msg = { id: 'msg_1', type: 'message', content: [{ type: 'text', text: 'ok' }, { type: 'tool_use', id: 't', name: 'x', input: good }] };
    const r = parseAiResponse(msg);
    expect(r.ok && r.data.category).toBe('plastic_bottles');
  });

  it('extracts JSON from fenced text blocks with prose', () => {
    const msg = { content: [{ type: 'text', text: 'Here you go:\n```json\n' + JSON.stringify(good) + '\n```\nThanks' }] };
    const r = parseAiResponse(msg);
    expect(r.ok).toBe(true);
  });

  it('extracts JSON from a plain string with braces inside strings', () => {
    const r = parseAiResponse(`Result: {"category":"oil_sheen","severity":4,"bottle_count":0,"confidence":0.8,"description":"Sheen {rainbow} near rocks","recommended_authority":"EAD"} end`);
    expect(r.ok && r.data.description).toBe('Sheen {rainbow} near rocks');
    expect(r.ok && r.data.estimated_volume).toBeNull();
  });

  it('normalises synonyms, percentages, string numbers and authority names', () => {
    const r = parseAiResponse({ category: 'Oil Spill', severity: '4.4', bottle_count: '0', confidence: '85%', description: ' film on water ', recommended_authority: 'Environment Agency Abu Dhabi' });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.data.category).toBe('oil_sheen');
      expect(r.data.severity).toBe(4);
      expect(r.data.confidence).toBeCloseTo(0.85);
      expect(r.data.description).toBe('film on water');
      expect(r.data.recommended_authority).toBe('EAD');
    }
  });

  it('clamps out-of-range severity and maps unknown authority to "unknown"', () => {
    const r = parseAiResponse({ ...good, severity: 9, recommended_authority: 'Police' });
    expect(r.ok && r.data.severity).toBe(5);
    expect(r.ok && r.data.recommended_authority).toBe('unknown');
  });

  it('pins severity 1 and zero bottles when category is none', () => {
    const r = parseAiResponse({ ...good, category: 'none', severity: 4, bottle_count: 3 });
    expect(r.ok && r.data.severity).toBe(1);
    expect(r.ok && r.data.bottle_count).toBe(0);
  });

  it('rejects unknown categories', () => {
    const r = parseAiResponse({ ...good, category: 'spaceship' });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/category/);
  });

  it('rejects missing description and confidence > 100', () => {
    expect(parseAiResponse({ ...good, description: '' }).ok).toBe(false);
    expect(parseAiResponse({ ...good, confidence: 140 }).ok).toBe(false);
  });

  it('never throws on garbage', () => {
    for (const g of [null, undefined, 42, 'no json here', '{broken', { content: [] }, []]) {
      const r = parseAiResponse(g as unknown);
      expect(r.ok).toBe(false);
    }
  });

  it('truncates very long descriptions', () => {
    const r = parseAiResponse({ ...good, description: 'x'.repeat(1000) });
    expect(r.ok && r.data.description.length).toBe(280);
  });
});

describe('extractJsonObject', () => {
  it('returns null for invalid JSON', () => {
    expect(extractJsonObject('{"a": }')).toBeNull();
  });
});
