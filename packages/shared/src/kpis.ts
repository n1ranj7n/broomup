import { OPEN_STATUSES } from './constants';
import type { Category, Report, ReportSource } from './types';

export interface Kpis {
  total: number;
  open: number;
  cleared: number;
  rejected: number;
  critical: number; // open and severity >= 4
  medianHoursToClear: number | null;
  bottlesFound: number;
  kgRemoved: number;
  bySource: Record<ReportSource, number>;
  byCategory: Partial<Record<Category, number>>;
}

export function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

type KpiReport = Pick<Report, 'status' | 'severity' | 'bottle_count' | 'source' | 'category' | 'reported_at' | 'cleared_at'> & { kg_removed?: number | null; crew_bottle_count?: number | null };

export function computeKpis(reports: KpiReport[]): Kpis {
  const bySource: Record<ReportSource, number> = { app: 0, whatsapp: 0 };
  const byCategory: Partial<Record<Category, number>> = {};
  const clearHours: number[] = [];
  let open = 0, cleared = 0, rejected = 0, critical = 0, bottles = 0, kg = 0;

  for (const r of reports) {
    bySource[r.source] = (bySource[r.source] ?? 0) + 1;
    if (r.category) byCategory[r.category] = (byCategory[r.category] ?? 0) + 1;
    // crew-confirmed bottle count wins over the AI estimate
    if (r.status !== 'rejected') bottles += r.crew_bottle_count ?? r.bottle_count ?? 0;
    kg += r.kg_removed ?? 0;
    if (OPEN_STATUSES.includes(r.status)) {
      open++;
      if ((r.severity ?? 0) >= 4) critical++;
    }
    if (r.status === 'rejected') rejected++;
    if (r.status === 'cleared') {
      cleared++;
      if (r.cleared_at) {
        const h = (Date.parse(r.cleared_at) - Date.parse(r.reported_at)) / 3_600_000;
        if (Number.isFinite(h) && h >= 0) clearHours.push(h);
      }
    }
  }
  const med = median(clearHours);
  return {
    total: reports.length,
    open, cleared, rejected, critical,
    medianHoursToClear: med == null ? null : Math.round(med * 10) / 10,
    bottlesFound: bottles,
    kgRemoved: Math.round(kg * 10) / 10,
    bySource, byCategory,
  };
}
