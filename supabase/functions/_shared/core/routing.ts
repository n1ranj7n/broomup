// GENERATED from packages/shared/src/routing.ts by scripts/sync-shared-to-functions.mjs. Do not edit.
import { haversineKm, regionFor } from './geo.ts';
import type { AuthorityCode, Category, Crew, Region, RoutingRule } from './types.ts';

export interface RoutingInput {
  category: Category;
  severity: number;
  lat: number;
  lng: number;
  region?: Region | null;
}

export interface RoutingResult {
  region: Region;
  authority_code: AuthorityCode | null; // null = no rule matched, needs manual triage
  escalated_to: AuthorityCode[];
  crew_id: string | null;
  crew_distance_km: number | null;
  matched_rule_id: string | null;
}

function specificity(r: RoutingRule): number {
  return (r.category ? 2 : 0) + (r.region ? 1 : 0);
}

export function matchingRules(rules: RoutingRule[], input: RoutingInput & { region: Region }): RoutingRule[] {
  return rules.filter(
    (r) =>
      (r.category == null || r.category === input.category) &&
      (r.region == null || r.region === input.region) &&
      input.severity >= (r.min_severity ?? 1),
  );
}

/**
 * Picks the owning authority (most specific non-escalation rule, then lowest priority),
 * collects escalation authorities, and picks the nearest active crew of the owner,
 * preferring crews based in the same region.
 * "none" never routes: there is nothing to clean.
 */
export function routeReport(rules: RoutingRule[], crews: Crew[], input: RoutingInput): RoutingResult {
  const region = input.region ?? regionFor(input.lat, input.lng);
  const empty: RoutingResult = { region, authority_code: null, escalated_to: [], crew_id: null, crew_distance_km: null, matched_rule_id: null };
  if (input.category === 'none') return empty;

  const matches = matchingRules(rules, { ...input, region });
  const primary = matches
    .filter((r) => !r.escalation)
    .sort((a, b) => specificity(b) - specificity(a) || a.priority - b.priority)[0];

  const escalated = Array.from(
    new Set(matches.filter((r) => r.escalation).map((r) => r.authority_code)),
  ).filter((c) => c !== primary?.authority_code);

  if (!primary) return { ...empty, escalated_to: escalated };

  const crew = pickCrew(crews, primary.authority_code, region, input.lat, input.lng);
  return {
    region,
    authority_code: primary.authority_code,
    escalated_to: escalated,
    crew_id: crew?.crew.id ?? null,
    crew_distance_km: crew ? Math.round(crew.km * 10) / 10 : null,
    matched_rule_id: primary.id,
  };
}

export function pickCrew(crews: Crew[], authority: AuthorityCode, region: Region, lat: number, lng: number) {
  const candidates = crews
    .filter((c) => c.active && c.authority_code === authority)
    .map((crew) => ({ crew, km: haversineKm(lat, lng, crew.base_lat, crew.base_lng), sameRegion: crew.region === region }))
    .sort((a, b) => Number(b.sameRegion) - Number(a.sameRegion) || a.km - b.km);
  return candidates[0] ?? null;
}
