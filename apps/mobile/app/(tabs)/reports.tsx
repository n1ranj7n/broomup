import { useState } from 'react';
import { FlatList, Pressable, RefreshControl, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CATEGORY_LABELS, OPEN_STATUSES, theme } from '@broomup/shared';
import type { Report } from '@broomup/shared';
import { isArabic, t } from '../../src/i18n';
import { useStore } from '../../src/lib/store';
import { Button, OfflineBanner, StatusPill, Text, Thumb } from '../../src/components/ui';

const c = theme.colors;
const rel = (iso: string) => {
  const m = Math.round((Date.now() - Date.parse(iso)) / 60000);
  return m < 60 ? `${Math.max(1, m)} min` : m < 1440 ? `${Math.round(m / 60)} h` : `${Math.round(m / 1440)} d`;
};

/** Design A6 list: Active / Cleared, "Waiting to send" pinned on top. */
export default function MyReports() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { myReports, pending, refresh } = useStore();
  const [tab, setTab] = useState<'active' | 'cleared'>('active');
  const [refreshing, setRefreshing] = useState(false);
  const ar = isArabic();
  const active = myReports.filter((r) => OPEN_STATUSES.includes(r.status));
  const done = myReports.filter((r) => !OPEN_STATUSES.includes(r.status));
  const rows = tab === 'active' ? active : done;

  return (
    <View style={{ flex: 1, backgroundColor: c.salt, paddingTop: insets.top }}>
      <OfflineBanner />
      <View style={{ padding: 20, gap: 14 }}>
        <Text variant="display" style={{ fontSize: 22 }}>{t('tabs.reports')}</Text>
        <View style={{ flexDirection: 'row', backgroundColor: '#fff', borderRadius: 999, padding: 3, borderWidth: 1, borderColor: c.line }}>
          {(['active', 'cleared'] as const).map((k) => (
            <Pressable key={k} onPress={() => setTab(k)} style={{ flex: 1, paddingVertical: 8, borderRadius: 999, backgroundColor: tab === k ? c.ink : 'transparent', alignItems: 'center' }}>
              <Text style={{ color: tab === k ? '#fff' : c.ink, fontSize: 14 }}>{t(k === 'active' ? 'reports.active' : 'reports.cleared')} {k === 'active' ? active.length : done.length}</Text>
            </Pressable>
          ))}
        </View>
      </View>
      {pending.length > 0 && (
        <Pressable onPress={() => router.push('/queued')} style={{ marginHorizontal: 20, marginBottom: 10, backgroundColor: '#fff', borderRadius: 16, padding: 12, flexDirection: 'row', gap: 12, alignItems: 'center' }}>
          <Thumb url={pending[0].photoUri} size={44} />
          <View style={{ flex: 1 }}>
            <Text variant="semi">{t('reports.waiting')}</Text>
            <Text style={{ fontSize: 12, color: c.slate }}>{t('queued.waiting', { i: 1, n: pending.length })}</Text>
          </View>
        </Pressable>
      )}
      <FlatList
        data={rows}
        keyExtractor={(r) => r.id}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await refresh(); setRefreshing(false); }} />}
        contentContainerStyle={{ paddingHorizontal: 20, gap: 10, paddingBottom: 120 }}
        ListEmptyComponent={
          <View style={{ gap: 14, paddingTop: 20 }}>
            <Text style={{ color: c.slate }}>{t('reports.empty')}</Text>
            <Button label={t('tabs.report')} onPress={() => router.push('/camera')} />
          </View>
        }
        renderItem={({ item: r }: { item: Report }) => (
          <Pressable onPress={() => router.push(`/report/${r.id}`)} style={{ backgroundColor: '#fff', borderRadius: 16, padding: 12, flexDirection: 'row', gap: 12, alignItems: 'center' }}>
            <Thumb url={r.photo_before_url} category={r.category} size={56} />
            <View style={{ flex: 1, gap: 4 }}>
              <Text variant="semi" numberOfLines={1}>{r.category ? CATEGORY_LABELS[r.category][ar ? 'ar' : 'en'] : t('queued.unchecked')}</Text>
              <Text style={{ fontSize: 12, color: c.slate }} numberOfLines={1}>{r.location_label ?? r.ref_code}</Text>
              <StatusPill status={r.status} />
            </View>
            <Text style={{ fontSize: 12, color: c.slate }}>{rel(r.reported_at)}</Text>
          </Pressable>
        )}
      />
    </View>
  );
}
