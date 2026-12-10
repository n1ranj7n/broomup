// GENERATED from packages/shared/src/constants.ts by scripts/sync-shared-to-functions.mjs. Do not edit.
import type { AuthorityCode, Category, RejectReason, ReportStatus } from './types.ts';

export const APP_NAME = 'BroomUp';
export const REF_PREFIX = 'BU-'; // design spec: BU- + 4 digits, sequential (BU-2187)

export const CATEGORY_LABELS: Record<Category, { en: string; ar: string }> = {
  // Arabic terms from design-system.md section 9 (pending native-speaker review)
  oil_sheen: { en: 'Oil sheen', ar: 'بقعة زيت' },
  tar_balls: { en: 'Tar balls', ar: 'كرات قار' },
  plastic_bottles: { en: 'Plastic bottles', ar: 'قوارير بلاستيكية' },
  general_litter: { en: 'Litter', ar: 'نفايات' },
  dumped_waste: { en: 'Dumped waste', ar: 'مخلفات ملقاة' },
  fishing_gear: { en: 'Fishing net', ar: 'شبكة صيد مهملة' },
  other: { en: 'Other', ar: 'شيء آخر' },
  none: { en: 'No pollution found', ar: 'لا يوجد تلوث' },
};

export const STATUS_LABELS: Record<ReportStatus, { en: string; ar: string }> = {
  reported: { en: 'Reported', ar: 'تم الإبلاغ' },
  verified: { en: 'Verified', ar: 'تم التحقق' },
  assigned: { en: 'Crew assigned', ar: 'تم تعيين فريق' },
  cleared: { en: 'Cleared', ar: 'تم التنظيف' },
  rejected: { en: 'Not actionable', ar: 'غير قابل للتنفيذ' },
};

export const OPEN_STATUSES: ReportStatus[] = ['reported', 'verified', 'assigned'];

/** Allowed manual status transitions (dashboard). Mirrored loosely by RLS + UI, not enforced in SQL. */
export const STATUS_TRANSITIONS: Record<ReportStatus, ReportStatus[]> = {
  reported: ['verified', 'assigned', 'rejected'],
  verified: ['assigned', 'cleared', 'rejected'],
  assigned: ['cleared', 'rejected', 'verified'],
  cleared: [],
  rejected: ['verified'],
};

export const AUTHORITY_NAMES: Record<AuthorityCode, string> = {
  EAD: 'Environment Agency Abu Dhabi',
  TADWEER: 'Tadweer (Abu Dhabi Waste Management Centre)',
  DM: 'Dubai Municipality',
  ADRM: 'Al Dhafra Region Municipality',
  COAST_GUARD: 'UAE Coast Guard',
};

/** Below this AI confidence the report is flagged for human review instead of auto-verified. */
export const AI_CONFIDENCE_THRESHOLD = 0.55;

/** Default Claude model for the analyze-report edge function (override with ANTHROPIC_MODEL). */
export const DEFAULT_AI_MODEL = 'claude-haiku-4-5';

export const STORAGE_BUCKET = 'report-photos';

/** Client-side compression target: long edge in px and JPEG quality. ~1000px keeps AI cost ~1.3k tokens/photo. */
export const IMAGE_MAX_EDGE = 1280;
export const IMAGE_JPEG_QUALITY = 0.7;

export function formatRef(seq: number): string {
  return `${REF_PREFIX}${String(seq).padStart(4, '0')}`;
}

export const REJECT_REASON_LABELS: Record<RejectReason, { en: string; ar: string }> = {
  duplicate: { en: 'Duplicate of another report', ar: 'مكرر لبلاغ آخر' },
  not_pollution: { en: 'No pollution in the photo', ar: 'لا يوجد تلوث في الصورة' },
  outside_area: { en: 'Outside the coverage area', ar: 'خارج منطقة التغطية' },
  unsafe_photo: { en: 'Photo not usable', ar: 'الصورة غير صالحة' },
};
