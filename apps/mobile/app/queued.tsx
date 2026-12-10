import { useEffect, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';
import { Check, RefreshCw } from 'lucide-react-native';
import { theme } from '@broomup/shared';
import { ltr, t } from '../src/i18n';
import { queue, useStore } from '../src/lib/store';
import { photoExists } from '../src/lib/photo';
import { Button, OfflineBanner, Text, Thumb } from '../src/components/ui';

const c = theme.colors;

/** Design A5: offline queue. */
export default function Queued() {
  const { localId } = useLocalSearchParams<{ localId?: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { pending, syncNow } = useStore();
  const [busy, setBusy] = useState(false);
  const [missing, setMissing] = useState<Record<string, boolean>>({});

  useEffect(() => {
    pending.forEach((p) => photoExists(p.photoUri).then((ok) => !ok && setMissing((m) => ({ ...m, [p.localId]: true }))));
  }, [pending]);

  const focus = pending.find((p) => p.localId === localId) ?? pending[0];

  return (
    <View style={{ flex: 1, backgroundColor: c.salt, paddingTop: insets.top }}>
      <OfflineBanner />
      <ScrollView contentContainerStyle={{ padding: 22, gap: 16 }}>
        <Svg width={96} height={96} viewBox="0 0 96 96">
          <Circle cx={48} cy={48} r={48} fill={c.foamTint} />
          <Path d="M22 60 C34 50 50 48 70 50" stroke={c.lagoon} strokeWidth={5} strokeLinecap="round" fill="none" />
          <Path d="M26 46 C37 38 50 36 66 37" stroke={c.lagoon} strokeWidth={5} strokeLinecap="round" fill="none" opacity={0.7} />
          <Path d="M14 72 C30 66 44 76 60 70 C70 66 78 68 84 70" stroke={c.mist} strokeWidth={3} fill="none" />
        </Svg>
        <Text variant="display" style={{ fontSize: 26 }}>{t('queued.title')}</Text>
        <Text style={{ color: c.slate }}>{t('queued.body')}</Text>
        {pending.map((p, i) => (
          <Pressable key={p.localId} onPress={() => p.status === 'failed' && queue.retry(p.localId).then(syncNow)} style={{ backgroundColor: '#fff', borderRadius: 16, padding: 12, flexDirection: 'row', gap: 12 }}>
            <Thumb url={p.photoUri} size={64} />
            <View style={{ flex: 1, gap: 4 }}>
              <Text variant="semi">{t('queued.unchecked')}</Text>
              {missing[p.localId] ? <Text style={{ color: c.danger, fontSize: 12 }}>The photo was removed from this phone. Take a new one to report.</Text>
                : p.status === 'failed' ? <Text style={{ color: c.danger, fontSize: 12 }}>{t('queued.failed')}</Text>
                : <Text style={{ color: c.slate, fontSize: 12 }}>{p.status === 'uploading' ? '…' : t('queued.waiting', { i: i + 1, n: pending.length })}</Text>}
            </View>
          </Pressable>
        ))}
        {focus && (
          <View style={{ gap: 6 }}>
            <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}><Check size={14} color={theme.severity.minor.fill} /><Text style={{ fontSize: 13, color: c.slate }}>{t('queued.coords', { coords: ltr(`${focus.lat.toFixed(4)}, ${focus.lng.toFixed(4)}`) })}</Text></View>
            <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}><Check size={14} color={theme.severity.minor.fill} /><Text style={{ fontSize: 13, color: c.slate }}>{t('queued.photo', { time: new Date(focus.capturedAt ?? focus.createdAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) })}</Text></View>
          </View>
        )}
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button kind="secondary" label={t('queued.tryNow')} icon={<RefreshCw size={16} color={c.ink} />} loading={busy} onPress={async () => { setBusy(true); await syncNow(); setBusy(false); }} style={{ flex: 1 }} />
          <Button label={t('queued.backToMap')} onPress={() => router.replace('/')} style={{ flex: 1 }} />
        </View>
      </ScrollView>
    </View>
  );
}
