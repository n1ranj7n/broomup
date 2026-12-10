import { describe, expect, it } from 'vitest';
import { balanceOf, canRedeem, pointsForTransition, potentialPoints, voucherCode, POINTS } from '../src/points';

const rep = { id: 'r1', reporter_id: 'u1', crew_bottle_count: 0 };

describe('pointsForTransition', () => {
  it('pays 40 on verification', () => {
    expect(pointsForTransition('reported', 'verified', rep)).toEqual([{ user_id: 'u1', report_id: 'r1', reason: 'report_verified', points: 40 }]);
  });

  it('pays verified + cleared when a report jumps straight to cleared', () => {
    const e = pointsForTransition('reported', 'cleared', rep);
    expect(e.map((x) => x.reason)).toEqual(['report_verified', 'report_cleared']);
    expect(balanceOf(e)).toBe(60);
  });

  it('adds +10 when the crew confirms a bottle count on clear', () => {
    const e = pointsForTransition('assigned', 'cleared', { ...rep, crew_bottle_count: 14 }, [{ report_id: 'r1', reason: 'report_verified', points: 40 }]);
    expect(e).toEqual([
      { user_id: 'u1', report_id: 'r1', reason: 'report_cleared', points: 20 },
      { user_id: 'u1', report_id: 'r1', reason: 'bottles_confirmed', points: 10 },
    ]);
  });

  it('is idempotent against the existing ledger', () => {
    const existing = [{ report_id: 'r1', reason: 'report_verified' as const, points: 40 }];
    expect(pointsForTransition('verified', 'assigned', rep, existing)).toEqual([]);
  });

  it('ignores ledger rows from other reports', () => {
    expect(pointsForTransition('reported', 'verified', rep, [{ report_id: 'other', reason: 'report_verified', points: 40 }])).toHaveLength(1);
  });

  it('enforces the 200/day cap, truncating the last award', () => {
    expect(pointsForTransition('reported', 'cleared', rep, [], 180)).toEqual([{ user_id: 'u1', report_id: 'r1', reason: 'report_verified', points: 20 }]);
    expect(pointsForTransition('reported', 'verified', rep, [], POINTS.DAILY_CAP)).toEqual([]);
  });

  it('claws back everything when rejected after payment, once', () => {
    const existing = [{ report_id: 'r1', reason: 'report_verified' as const, points: 40 }];
    expect(pointsForTransition('verified', 'rejected', rep, existing)).toEqual([{ user_id: 'u1', report_id: 'r1', reason: 'report_rejected_clawback', points: -40 }]);
    expect(pointsForTransition('verified', 'rejected', rep, [...existing, { report_id: 'r1', reason: 'report_rejected_clawback', points: -40 }])).toEqual([]);
  });

  it('clawback is not limited by the daily cap', () => {
    expect(pointsForTransition('verified', 'rejected', rep, [{ report_id: 'r1', reason: 'report_verified', points: 40 }], 999)[0].points).toBe(-40);
  });

  it('pays nothing for rejection before verification, anonymous (WhatsApp) reports, or no-op transitions', () => {
    expect(pointsForTransition('reported', 'rejected', rep)).toEqual([]);
    expect(pointsForTransition('reported', 'verified', { ...rep, reporter_id: null })).toEqual([]);
    expect(pointsForTransition('verified', 'verified', rep)).toEqual([]);
  });

  it('potentialPoints', () => {
    expect(potentialPoints('reported')).toBe(60);
    expect(potentialPoints('cleared')).toBe(0);
  });
});

describe('redemption', () => {
  const reward = { cost_points: 100, stock: 5, active: true };
  it('checks balance, stock and active flag', () => {
    expect(canRedeem(100, reward)).toEqual({ ok: true });
    expect(canRedeem(99, reward)).toEqual({ ok: false, reason: 'insufficient_points' });
    expect(canRedeem(500, { ...reward, stock: 0 })).toEqual({ ok: false, reason: 'out_of_stock' });
    expect(canRedeem(500, { ...reward, stock: null })).toEqual({ ok: true });
    expect(canRedeem(500, { ...reward, active: false })).toEqual({ ok: false, reason: 'inactive' });
  });
  it('balance sums positives and negatives', () => {
    expect(balanceOf([{ points: 40 }, { points: 20 }, { points: -30 }])).toBe(30);
  });
  it('makes voucher codes in the expected format', () => {
    expect(voucherCode()).toMatch(/^BU-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
  });
});
