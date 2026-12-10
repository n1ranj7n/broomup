// GENERATED from packages/shared/src/points.ts by scripts/sync-shared-to-functions.mjs. Do not edit.
import type { PointsEntry, PointsReason, ReportStatus, Reward } from './types.ts';

/**
 * Points rules (design spec A7 "How points work"). MIRRORED IN SQL:
 * supabase/migrations/20261206000002_points_rewards.sql (public.award_points_for_report). Change both together;
 * scripts/validate-sql.sh checks the seeded balance against this file.
 *
 *  - verified (AI-confident or staff-verified): 40
 *  - cleared (crew uploaded an after photo): +20
 *  - bottle count confirmed by the crew on clear (crew_bottle_count > 0): +10
 *  - daily cap: at most 200 points earned per user per day (anti-spam); excess is dropped, not deferred
 *  - rejected after points were paid: claw back everything paid for that report
 * Points only go to signed-in app reporters (WhatsApp reporters have no account yet).
 */
export const POINTS = {
  VERIFIED: 40,
  CLEARED: 20,
  BOTTLES_CONFIRMED: 10,
  DAILY_CAP: 200,
} as const;

export interface PointsReportInput {
  id: string;
  reporter_id: string | null;
  crew_bottle_count?: number | null;
}

export type NewPointsEntry = Pick<PointsEntry, 'user_id' | 'report_id' | 'reason' | 'points'>;

/** What a report can still earn (used for "40 points once a crew verifies it" copy). */
export function potentialPoints(status: ReportStatus): number {
  if (status === 'rejected' || status === 'cleared') return 0;
  return POINTS.VERIFIED + POINTS.CLEARED;
}

/**
 * Ledger entries to insert for a status transition. Idempotent against `existing` (rows already written
 * for this report): never pays the same reason twice. `earnedToday` = positive points the user already
 * earned today, for the daily cap.
 */
export function pointsForTransition(
  prev: ReportStatus | null,
  next: ReportStatus,
  report: PointsReportInput,
  existing: Array<Pick<PointsEntry, 'reason' | 'points' | 'report_id'>> = [],
  earnedToday = 0,
): NewPointsEntry[] {
  if (!report.reporter_id || prev === next) return [];
  const forReport = existing.filter((e) => e.report_id === report.id);
  const has = (r: PointsReason) => forReport.some((e) => e.reason === r);
  const out: NewPointsEntry[] = [];
  let room = Math.max(0, POINTS.DAILY_CAP - earnedToday);
  const pay = (reason: PointsReason, points: number) => {
    const p = Math.min(points, room);
    if (p <= 0) return;
    room -= p;
    out.push({ user_id: report.reporter_id!, report_id: report.id, reason, points: p });
  };

  if (next === 'rejected') {
    const paid = forReport.reduce((s, e) => s + e.points, 0);
    if (paid > 0 && !has('report_rejected_clawback')) {
      out.push({ user_id: report.reporter_id, report_id: report.id, reason: 'report_rejected_clawback', points: -paid });
    }
    return out;
  }
  // Reaching assigned or cleared implies the report was verified, even if a step was skipped.
  if ((next === 'verified' || next === 'assigned' || next === 'cleared') && !has('report_verified')) pay('report_verified', POINTS.VERIFIED);
  if (next === 'cleared' && !has('report_cleared')) pay('report_cleared', POINTS.CLEARED);
  if (next === 'cleared' && (report.crew_bottle_count ?? 0) > 0 && !has('bottles_confirmed')) pay('bottles_confirmed', POINTS.BOTTLES_CONFIRMED);
  return out;
}

export function balanceOf(ledger: Array<Pick<PointsEntry, 'points'>>): number {
  return ledger.reduce((s, e) => s + e.points, 0);
}

export type RedeemCheck = { ok: true } | { ok: false; reason: 'inactive' | 'out_of_stock' | 'insufficient_points' };

export function canRedeem(balance: number, reward: Pick<Reward, 'cost_points' | 'stock' | 'active'>): RedeemCheck {
  if (!reward.active) return { ok: false, reason: 'inactive' };
  if (reward.stock != null && reward.stock <= 0) return { ok: false, reason: 'out_of_stock' };
  if (balance < reward.cost_points) return { ok: false, reason: 'insufficient_points' };
  return { ok: true };
}

/** Demo voucher code, e.g. BU-7Q4K-9XPA. Not cryptographically secure (concept vouchers only). */
export function voucherCode(rand: () => number = Math.random): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const block = () => Array.from({ length: 4 }, () => alphabet[Math.floor(rand() * alphabet.length)]).join('');
  return `BU-${block()}-${block()}`;
}
