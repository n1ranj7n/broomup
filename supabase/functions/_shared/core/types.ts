// GENERATED from packages/shared/src/types.ts by scripts/sync-shared-to-functions.mjs. Do not edit.
// Core domain types shared by mobile, dashboard and (via sync script) edge functions.
// Keep this file free of runtime imports so it can be copied into Deno functions as-is.

export const CATEGORIES = [
  'oil_sheen',
  'tar_balls',
  'plastic_bottles',
  'general_litter',
  'dumped_waste',
  'fishing_gear',
  'other',
  'none',
] as const;
export type Category = (typeof CATEGORIES)[number];

export const REPORT_STATUSES = ['reported', 'verified', 'assigned', 'cleared', 'rejected'] as const;
export type ReportStatus = (typeof REPORT_STATUSES)[number];

export const REPORT_SOURCES = ['app', 'whatsapp'] as const;
export type ReportSource = (typeof REPORT_SOURCES)[number];

export const REGIONS = ['dubai', 'abu_dhabi_city', 'al_dhafra', 'northern_emirates', 'other'] as const;
export type Region = (typeof REGIONS)[number];

export const AUTHORITY_CODES = ['EAD', 'TADWEER', 'DM', 'ADRM', 'COAST_GUARD'] as const;
export type AuthorityCode = (typeof AUTHORITY_CODES)[number];

export type Severity = 1 | 2 | 3 | 4 | 5;

/** Design B5 overflow: "Mark not actionable" requires one of these. */
export const REJECT_REASONS = ['duplicate', 'not_pollution', 'outside_area', 'unsafe_photo'] as const;
export type RejectReason = (typeof REJECT_REASONS)[number];

export type UserRole = 'citizen' | 'crew' | 'authority' | 'admin';

export interface Profile {
  id: string;
  display_name: string | null;
  phone: string | null;
  role: UserRole;
  crew_id: string | null;
  authority_code: AuthorityCode | null;
  locale: 'en' | 'ar';
  created_at: string;
}

export interface AiClassification {
  category: Category;
  severity: Severity;
  bottle_count: number;
  estimated_volume: string | null;
  confidence: number; // 0..1
  description: string;
  recommended_authority: AuthorityCode | 'unknown';
}

export interface Report {
  id: string;
  ref_code: string; // e.g. BU-2187, shown to reporters and on WhatsApp
  source: ReportSource;
  status: ReportStatus;
  reporter_id: string | null;
  reporter_phone: string | null; // WhatsApp reports only
  lat: number;
  lng: number;
  geohash: string | null;
  region: Region | null;
  location_label: string | null;
  photo_before_url: string | null;
  photo_after_url: string | null;
  note: string | null;
  category: Category | null;
  severity: Severity | null;
  bottle_count: number;
  estimated_volume: string | null;
  ai_confidence: number | null;
  ai_description: string | null;
  ai_recommended_authority: string | null;
  ai_raw: unknown | null;
  needs_review: boolean;
  reporter_confirmed: boolean;
  authority_code: AuthorityCode | null;
  escalated_to: AuthorityCode[];
  assigned_crew_id: string | null;
  kg_removed: number | null; // entered by crew in the Mark cleared dialog
  crew_bottle_count: number | null; // bottles confirmed by crew on clear (earns the bottle bonus)
  crew_note: string | null;
  status_reason: RejectReason | null;
  created_at: string;
  reported_at: string;
  verified_at: string | null;
  assigned_at: string | null;
  cleared_at: string | null;
  rejected_at: string | null;
  updated_at: string;
}

export type ReportEventType =
  | 'status_change'
  | 'ai_classified'
  | 'routed'
  | 'reporter_confirmed'
  | 'note'
  | 'whatsapp_sent'
  | 'crew_dispatched';

export interface ReportEvent {
  id: string;
  report_id: string;
  event_type: ReportEventType;
  status: ReportStatus | null;
  note: string | null;
  actor_id: string | null;
  created_at: string;
}

export interface Authority {
  code: AuthorityCode;
  name_en: string;
  name_ar: string;
  scope: string;
  contact_phone: string | null;
  contact_url: string | null;
}

export interface Crew {
  id: string;
  name: string;
  authority_code: AuthorityCode;
  region: Region;
  whatsapp_phone: string | null;
  base_lat: number;
  base_lng: number;
  active: boolean;
}

export interface RoutingRule {
  id: string;
  category: Category | null; // null = any category
  region: Region | null; // null = any region
  min_severity: number; // rule applies when severity >= min_severity
  authority_code: AuthorityCode;
  priority: number; // lower wins among equally specific rules
  escalation: boolean; // true = also notify, never the primary owner
}

export type PointsReason = 'report_verified' | 'report_cleared' | 'bottles_confirmed' | 'report_rejected_clawback' | 'redemption' | 'bonus';

export interface PointsEntry {
  id: string;
  user_id: string;
  report_id: string | null;
  redemption_id: string | null;
  reason: PointsReason;
  points: number; // negative for clawbacks and redemptions
  created_at: string;
}

export interface Reward {
  id: string;
  partner: string;
  title_en: string;
  title_ar: string;
  description: string;
  cost_points: number;
  stock: number | null; // null = unlimited
  active: boolean;
  is_concept: boolean; // true = partner not signed, shown as concept only
}

export interface Redemption {
  id: string;
  user_id: string;
  reward_id: string;
  points_spent: number;
  code: string;
  status: 'issued' | 'used' | 'cancelled';
  created_at: string;
}
