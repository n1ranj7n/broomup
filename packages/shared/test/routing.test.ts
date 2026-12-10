import { describe, expect, it } from 'vitest';
import { routeReport, pickCrew } from '../src/routing';
import { regionFor, geohashEncode, directionsUrl, haversineKm } from '../src/geo';
import { DEMO_CREWS, DEMO_ROUTING_RULES, buildDemoReports } from '../src/demoData';
import type { RoutingRule } from '../src/types';

const MIRFA = { lat: 24.1003, lng: 53.4335 };
const CORNICHE = { lat: 24.4762, lng: 54.333 };
const JUMEIRAH = { lat: 25.229, lng: 55.259 };
const SHARJAH = { lat: 25.36, lng: 55.39 };

describe('regionFor', () => {
  it('classifies demo sites', () => {
    expect(regionFor(MIRFA.lat, MIRFA.lng)).toBe('al_dhafra');
    expect(regionFor(24.2952, 53.2981)).toBe('al_dhafra'); // Marawah
    expect(regionFor(CORNICHE.lat, CORNICHE.lng)).toBe('abu_dhabi_city');
    expect(regionFor(JUMEIRAH.lat, JUMEIRAH.lng)).toBe('dubai');
    expect(regionFor(SHARJAH.lat, SHARJAH.lng)).toBe('northern_emirates');
    expect(regionFor(25.12, 56.35)).toBe('other'); // Fujairah
  });
});

describe('routeReport', () => {
  const route = (category: any, severity: number, p: { lat: number; lng: number }) =>
    routeReport(DEMO_ROUTING_RULES, DEMO_CREWS, { category, severity, ...p });

  it('sends Al Mirfa bottles to Al Dhafra Municipality and the Mirfa crew', () => {
    const r = route('plastic_bottles', 3, MIRFA);
    expect(r.authority_code).toBe('ADRM');
    expect(r.crew_id).toBe(DEMO_CREWS.find((c) => c.name === 'ADRM Mirfa Beach Team')!.id);
    expect(r.crew_distance_km).toBeLessThan(5);
  });

  it('sends Corniche litter to Tadweer', () => {
    expect(route('general_litter', 2, CORNICHE).authority_code).toBe('TADWEER');
  });

  it('sends oil in Abu Dhabi to EAD, escalating to Coast Guard only at severity >= 4', () => {
    const low = route('oil_sheen', 3, MIRFA);
    expect(low.authority_code).toBe('EAD');
    expect(low.escalated_to).toEqual([]);
    const high = route('oil_sheen', 4, MIRFA);
    expect(high.authority_code).toBe('EAD');
    expect(high.escalated_to).toEqual(['COAST_GUARD']);
  });

  it('routes everything in Dubai to Dubai Municipality', () => {
    for (const c of ['oil_sheen', 'plastic_bottles', 'dumped_waste', 'fishing_gear', 'other'] as const) {
      expect(route(c, 2, JUMEIRAH).authority_code).toBe('DM');
    }
  });

  it('falls back to Coast Guard for oil outside known regions', () => {
    expect(route('oil_sheen', 2, SHARJAH).authority_code).toBe('COAST_GUARD');
  });

  it('leaves litter in Sharjah unrouted for manual triage', () => {
    const r = route('general_litter', 2, SHARJAH);
    expect(r.authority_code).toBeNull();
    expect(r.crew_id).toBeNull();
  });

  it('never routes "none"', () => {
    const r = route('none', 5, MIRFA);
    expect(r.authority_code).toBeNull();
    expect(r.escalated_to).toEqual([]);
  });

  it('prefers more specific rules over priority', () => {
    const rules: RoutingRule[] = [
      { id: 'a', category: null, region: 'al_dhafra', min_severity: 1, authority_code: 'TADWEER', priority: 1, escalation: false },
      { id: 'b', category: 'general_litter', region: null, min_severity: 1, authority_code: 'EAD', priority: 99, escalation: false },
    ];
    expect(routeReport(rules, [], { category: 'general_litter', severity: 1, ...MIRFA }).matched_rule_id).toBe('b');
  });

  it('respects min_severity on primary rules', () => {
    const rules: RoutingRule[] = [
      { id: 'hi', category: 'oil_sheen', region: null, min_severity: 4, authority_code: 'COAST_GUARD', priority: 1, escalation: false },
      { id: 'lo', category: 'oil_sheen', region: null, min_severity: 1, authority_code: 'EAD', priority: 5, escalation: false },
    ];
    expect(routeReport(rules, [], { category: 'oil_sheen', severity: 2, ...MIRFA }).authority_code).toBe('EAD');
    expect(routeReport(rules, [], { category: 'oil_sheen', severity: 5, ...MIRFA }).authority_code).toBe('COAST_GUARD');
  });

  it('skips inactive crews and prefers same-region crews', () => {
    const crews = DEMO_CREWS.map((c) => (c.name === 'ADRM Mirfa Beach Team' ? { ...c, active: false } : c));
    expect(routeReport(DEMO_ROUTING_RULES, crews, { category: 'plastic_bottles', severity: 3, ...MIRFA }).crew_id).toBeNull();
    const eadCorniche = pickCrew(DEMO_CREWS, 'EAD', 'abu_dhabi_city', CORNICHE.lat, CORNICHE.lng);
    expect(eadCorniche?.crew.name).toBe('EAD Abu Dhabi Marine Response');
  });

  it('agrees with the demo data authority assignment', () => {
    const { reports } = buildDemoReports(Date.parse('2026-12-10T10:00:00Z'));
    for (const r of reports.filter((x) => x.category && x.category !== 'none' && x.authority_code)) {
      expect(route(r.category!, r.severity ?? 1, r).authority_code).toBe(r.authority_code);
    }
  });
});

describe('geo helpers', () => {
  it('encodes geohash like the reference implementation', () => {
    expect(geohashEncode(57.64911, 10.40744, 11)).toBe('u4pruydqqvj');
    expect(geohashEncode(24.1003, 53.4335).length).toBe(7);
  });
  it('builds a Google Maps directions link', () => {
    expect(directionsUrl(24.1003, 53.4335)).toBe('https://www.google.com/maps/dir/?api=1&destination=24.100300,53.433500');
  });
  it('computes distances', () => {
    expect(haversineKm(24.4762, 54.333, 24.1003, 53.4335)).toBeGreaterThan(95);
    expect(haversineKm(24.4762, 54.333, 24.1003, 53.4335)).toBeLessThan(110);
  });
});
