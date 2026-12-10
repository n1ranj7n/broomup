import { computeKpis, theme } from '@broomup/shared';
import type { Report } from '@broomup/shared';
import { hoursToLabel } from '../lib/format';
import { Sparkline } from './Sparkline';

const DAY = 86_400_000;

function perDay(reports: Report[], pick: (r: Report) => number, dateOf: (r: Report) => string | null, now: number): number[] {
  const out = Array(7).fill(0);
  for (const r of reports) {
    const d = dateOf(r);
    if (!d) continue;
    const idx = 6 - Math.floor((now - Date.parse(d)) / DAY);
    if (idx >= 0 && idx < 7) out[idx] += pick(r);
  }
  return out;
}

/** Design B1, plus a 5th cell for reports by source (required by the tech brief). */
export function KpiStrip({ reports, loading }: { reports: Report[]; loading: boolean }) {
  const now = Date.now();
  const week = reports.filter((r) => now - Date.parse(r.reported_at) < 7 * DAY);
  const k = computeKpis(reports);
  const kw = computeKpis(week);
  const topPlace = Object.entries(
    week.reduce<Record<string, number>>((acc, r) => {
      if (r.status !== 'rejected' && r.location_label) acc[r.location_label] = (acc[r.location_label] ?? 0) + (r.crew_bottle_count ?? r.bottle_count ?? 0);
      return acc;
    }, {}),
  ).sort((a, b) => b[1] - a[1])[0]?.[0];
  const v = (x: string | number) => (loading ? '-' : x);
  const median = kw.medianHoursToClear;
  const [mh, mm] = median == null ? ['-', ''] : hoursToLabel(median).split(' ');

  return (
    <div className="kpis">
      <div className="kpi">
        <span className="label">Open reports</span>
        <span className="value">{v(k.open)}</span>
        <Sparkline values={perDay(reports, () => 1, (r) => r.reported_at, now)} color={theme.severity.serious.text} />
        <span className="sub" style={{ color: k.critical ? theme.severity.serious.text : undefined }}>{k.critical} serious or hazard</span>
      </div>
      <div className="kpi">
        <span className="label">Median time to clear (7 days)</span>
        <span className="value">{v(mh)}{mm && <small>{mm}</small>}</span>
        <Sparkline values={perDay(week.filter((r) => r.cleared_at), (r) => (Date.parse(r.cleared_at!) - Date.parse(r.reported_at)) / 3.6e6, (r) => r.cleared_at, now)} color={theme.severity.minor.text} />
        <span className="sub">{kw.cleared} cleared this week</span>
      </div>
      <div className="kpi">
        <span className="label">Plastic bottles found this week</span>
        <span className="value">{v(kw.bottlesFound)}</span>
        <Sparkline bars values={perDay(week.filter((r) => r.status !== 'rejected'), (r) => r.crew_bottle_count ?? r.bottle_count ?? 0, (r) => r.reported_at, now)} color={theme.colors.lagoon} />
        <span className="sub">{topPlace ? `Top: ${topPlace}` : 'No bottles yet'}</span>
      </div>
      <div className="kpi">
        <span className="label">Waste removed this week</span>
        <span className="value">{v(Math.round(kw.kgRemoved))}<small>kg</small></span>
        <Sparkline bars values={perDay(week, (r) => r.kg_removed ?? 0, (r) => r.cleared_at, now)} color={theme.colors.success} />
        <span className="sub">{kw.cleared} reports cleared</span>
      </div>
      <div className="kpi">
        <span className="label">Reports by source</span>
        <span className="value">{v(k.bySource.app)}<small>app</small> {v(k.bySource.whatsapp)}<small>WA</small></span>
        <span />
        <span className="sub">{k.total} total, {k.rejected} not actionable</span>
      </div>
    </div>
  );
}
