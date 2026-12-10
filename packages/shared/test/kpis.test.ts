import { describe, expect, it } from 'vitest';
import { computeKpis, median } from '../src/kpis';
import { buildDemoReports } from '../src/demoData';

describe('kpis', () => {
  it('median', () => {
    expect(median([])).toBeNull();
    expect(median([5, 1, 3])).toBe(3);
    expect(median([4, 1, 3, 2])).toBe(2.5);
  });
  it('computes demo KPIs', () => {
    const { reports } = buildDemoReports(Date.parse('2026-12-10T10:00:00Z'));
    const k = computeKpis(reports);
    expect(k.total).toBe(reports.length);
    expect(k.open + k.cleared + k.rejected).toBe(k.total);
    expect(k.bySource.app + k.bySource.whatsapp).toBe(k.total);
    expect(k.medianHoursToClear).toBeGreaterThan(0);
    expect(k.bottlesFound).toBeGreaterThan(100);
  });
  it('excludes rejected reports from bottles', () => {
    const base = { source: 'app' as const, category: 'plastic_bottles' as const, severity: 2 as const, reported_at: '2026-12-01T00:00:00Z', cleared_at: null };
    const k = computeKpis([{ ...base, status: 'rejected', bottle_count: 50 }, { ...base, status: 'reported', bottle_count: 5 }]);
    expect(k.bottlesFound).toBe(5);
  });
});

import { severityKey, isHazard } from '../src/theme';
describe('severity mapping (data 1-5 -> design levels)', () => {
  it('maps numbers to design keys', () => {
    expect([1, 2, 3, 4, 5].map((s) => severityKey(s))).toEqual(['minor', 'minor', 'moderate', 'serious', 'hazard']);
    expect(severityKey(4, 'oil_sheen')).toBe('hazard');
    expect(severityKey(null)).toBe('minor');
  });
  it('hazard rule: oil and tar always show the safety line', () => {
    expect(isHazard('tar_balls', 2)).toBe(true);
    expect(isHazard('general_litter', 3)).toBe(false);
    expect(isHazard('dumped_waste', 5)).toBe(true);
  });
});
