import { useEffect, useState } from 'react';
import { CATEGORY_LABELS, STATUS_LABELS, buildDemoReports } from '@broomup/shared';
import type { Category, ReportStatus } from '@broomup/shared';
import { DEMO_MODE } from '../lib/config';
import { dateTime } from '../lib/format';
import { supabase } from '../lib/supabase';
import { SeverityChip } from './Chips';

interface PublicReport {
  ref_code: string; category: Category | null; severity: number | null; status: ReportStatus; location_label: string | null;
  photo_before_url: string | null; photo_after_url: string | null; reported_at: string; verified_at: string | null;
  assigned_at: string | null; cleared_at: string | null; rejected_at: string | null; kg_removed: number | null;
}

/** Design D: public status page for WhatsApp links (/r/BU-1234). No reporter info. */
export function PublicStatus({ refCode }: { refCode: string }) {
  const [data, setData] = useState<PublicReport | null | undefined>(undefined);
  useEffect(() => {
    if (DEMO_MODE) {
      setData((buildDemoReports().reports.find((r) => r.ref_code === refCode.toUpperCase()) as PublicReport | undefined) ?? null);
      return;
    }
    supabase!.rpc('public_report_status', { p_ref: refCode }).then(({ data }) => setData((data as PublicReport) ?? null));
  }, [refCode]);

  if (data === undefined) return <div className="public"><div className="skeleton" style={{ height: 200 }} /></div>;
  if (data === null) return <div className="public"><span className="wordmark" style={{ color: 'var(--ink)' }}>broom<span style={{ color: 'var(--lagoon)' }}>up</span></span><p>This report link has expired or doesn't exist.</p></div>;
  const steps: Array<[ReportStatus, string | null]> = [['reported', data.reported_at], ['verified', data.verified_at], ['assigned', data.assigned_at], ['cleared', data.cleared_at]];
  return (
    <div className="public">
      <span className="wordmark" style={{ color: 'var(--ink)' }}>broom<span style={{ color: 'var(--lagoon)' }}>up</span></span>
      <h2 className="ltr" style={{ margin: 0 }}>{data.ref_code}</h2>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <b>{data.category ? CATEGORY_LABELS[data.category].en : 'Report'}</b> <SeverityChip severity={data.severity} category={data.category} />
      </div>
      <div className="muted">{data.location_label}</div>
      <div className={`photo ${data.photo_after_url ? 'split' : ''}`}>
        {data.photo_before_url && <img src={data.photo_before_url} alt="Before" />}
        {data.photo_after_url && <img src={data.photo_after_url} alt="After" />}
      </div>
      {!data.photo_after_url && <div className="small muted">After photo appears when the crew clears it.</div>}
      <ol className="timeline">
        {(data.status === 'rejected' ? ([['reported', data.reported_at], ['rejected', data.rejected_at]] as Array<[ReportStatus, string | null]>) : steps).map(([s, at]) => (
          <li key={s}><span className={`dot ${at ? '' : 'ev'}`} /><span><b>{STATUS_LABELS[s].en}</b></span><span className="t">{at ? dateTime(at) : ''}</span></li>
        ))}
      </ol>
      {data.kg_removed != null && <div className="small">{data.kg_removed} kg removed by the crew.</div>}
    </div>
  );
}
