import { useCallback, useEffect, useState } from 'react';
import { Image, Pressable, ScrollView, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ChevronLeft } from 'lucide-react-native';
import { CATEGORY_LABELS, POINTS, REJECT_REASON_LABELS, theme } from '@broomup/shared';
import type { Report, ReportEvent } from '@broomup/shared';
import { isArabic, ltr, t } from '../../src/i18n';
import { backend } from '../../src/lib/backend';
import { useStore } from '../../src/lib/store';
import { Button, SeverityChip, StatusPill, Text, photoSource } from '../../src/components/ui';
import { Timeline } from '../../src/components/Timeline';

const c = theme.colors;
const clock = (iso: string | null) => (iso ? new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : '');

/** Design A6 detail: before/after, severity + status, tideline timeline, points block. */
export default function ReportDetail() {
  const { id, sent } = useLocalSearchParams<{ id: string; sent?: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { myReports, ledger, session } = useStore();
  const [report, setReport] = useState<Report | null>(null);
  const [events, setEvents] = useState<ReportEvent[]>([]);
  const [toast, setToast] = useState(sent === '1');
  const ar = isArabic();
  const mine = myReports.find((r) => r.id === id);

  const load = useCallback(async () => {
    const [r, e] = await Promise.all([backend.report(id!), backend.events(id!).catch(() => [])]);
    setReport(r); setEvents(e);
  }, [id]);
  useEffect(() => { load(); }, [load, mine?.status]);
  useEffect(() => { if (toast) { const tm = setTimeout(() => setToast(false), 2500); return () => clearTimeout(tm); } }, [toast]);

  const r = mine ? { ...report, ...mine } as Report : report;
  if (!r) return <View style={{ flex: 1, backgroundColor: c.salt }} />;
  const isMine = r.reporter_id != null && r.reporter_id === session?.userId;
  const earned = ledger.filter((e) => e.report_id === r.id).reduce((s, e) => s + e.points, 0);
  const before = photoSource(r.photo_before_url, r.category);
  const after = photoSource(r.photo_after_url, r.category);

  return (
    <View style={{ flex: 1, backgroundColor: c.salt }}>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 8, padding: 20, gap: 16, paddingBottom: 60 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/reports'))} style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' }}>
            <ChevronLeft size={20} color={c.ink} style={{ transform: [{ scaleX: ar ? -1 : 1 }] }} />
          </Pressable>
          <View style={{ flex: 1 }}>
            <Text variant="displaySemi" style={{ fontSize: 17 }}>{ltr(r.ref_code)}</Text>
            <Text style={{ fontSize: 13, color: c.slate }} numberOfLines={1}>{r.category ? CATEGORY_LABELS[r.category][ar ? 'ar' : 'en'] : t('queued.unchecked')}{r.location_label ? `, ${r.location_label}` : ''}</Text>
          </View>
        </View>

        <View style={{ height: 158, borderRadius: 16, overflow: 'hidden', flexDirection: 'row', gap: 2, backgroundColor: c.sand }}>
          {before && (
            <View style={{ flex: 1 }}>
              <Image source={before} style={{ width: '100%', height: '100%' }} />
              <View style={label}><Text style={{ color: '#fff', fontSize: 11 }}>{t('detail.before', { t: clock(r.reported_at) })}</Text></View>
            </View>
          )}
          {after && (
            <View style={{ flex: 1 }}>
              <Image source={after} style={{ width: '100%', height: '100%' }} />
              <View style={label}><Text style={{ color: '#fff', fontSize: 11 }}>{t('detail.after', { t: clock(r.cleared_at) })}</Text></View>
            </View>
          )}
        </View>
        {!after && <Text style={{ fontSize: 12, color: c.slate }}>{t('detail.afterPending')}</Text>}

        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <SeverityChip severity={r.severity} category={r.category} />
          <StatusPill status={r.status} />
        </View>

        <View style={{ backgroundColor: '#fff', borderRadius: 16, padding: 16 }}>
          <Timeline report={r} events={events} />
          {r.status === 'rejected' && r.status_reason && <Text style={{ color: c.slate, fontSize: 12.5 }}>{REJECT_REASON_LABELS[r.status_reason][ar ? 'ar' : 'en']}</Text>}
        </View>

        {isMine && r.status !== 'rejected' && (
          <View style={{ backgroundColor: c.foamTint, borderRadius: 14, padding: 14 }}>
            <Text style={{ color: c.lagoonDeep }}>{earned > 0 ? t('detail.pointsAdded', { n: earned }) : t('detail.pointsPending', { n: POINTS.VERIFIED })}</Text>
          </View>
        )}
        {r.status === 'rejected' && isMine && <Button label={t('detail.notActionable')} onPress={() => router.replace('/camera')} />}
      </ScrollView>
      {toast && (
        <View style={{ position: 'absolute', bottom: insets.bottom + 30, alignSelf: 'center', backgroundColor: c.ink, borderRadius: 12, paddingHorizontal: 16, paddingVertical: 10 }}>
          <Text style={{ color: '#fff' }}>{t('confirm.sent')}</Text>
        </View>
      )}
    </View>
  );
}

const label = { position: 'absolute', bottom: 6, start: 6, backgroundColor: 'rgba(13,46,54,.78)', borderRadius: 6, paddingHorizontal: 7, paddingVertical: 1 } as const;
