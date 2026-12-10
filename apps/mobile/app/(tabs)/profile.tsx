import { useState } from 'react';
import { Alert, Pressable, ScrollView, Switch, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DEMO_AI_PRESETS, theme } from '@broomup/shared';
import type { DemoPreset } from '@broomup/shared';
import { isArabic, setLanguage, t } from '../../src/i18n';
import { backend } from '../../src/lib/backend';
import { useStore } from '../../src/lib/store';
import { Button, ConceptTag, OfflineBanner, Text } from '../../src/components/ui';

const c = theme.colors;

/** Design A8: profile, stats, language (restart for RTL), privacy toggles, demo controls. */
export default function Profile() {
  const insets = useSafeAreaInsets();
  const { session, myReports, refreshSession } = useStore();
  const [openData, setOpenData] = useState(true);
  const [preset, setPreset] = useState<DemoPreset>(backend.getDemoPreset?.() ?? 'bottles');
  const ar = isArabic();
  const name = session?.email?.split('@')[0] ?? (session?.isGuest ? 'Guest' : '');
  const initials = name.slice(0, 2).toUpperCase() || 'BU';
  const cleared = myReports.filter((r) => r.status === 'cleared').length;
  const bottles = myReports.filter((r) => r.status !== 'rejected').reduce((s, r) => s + (r.crew_bottle_count ?? r.bottle_count ?? 0), 0);

  const switchLang = (next: 'en' | 'ar') => {
    if ((next === 'ar') === ar) return;
    Alert.alert('', next === 'ar' ? t('profile.switchAr') : t('profile.switchEn'), [
      { text: t('cancel'), style: 'cancel' },
      { text: t('ok'), onPress: () => setLanguage(next) },
    ]);
  };

  const Row = ({ label, right, note }: { label: string; right: React.ReactNode; note?: string }) => (
    <View style={{ paddingVertical: 12, paddingHorizontal: 14, borderTopWidth: 1, borderTopColor: c.line, gap: 4 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, minHeight: 28 }}>
        <Text style={{ flex: 1 }}>{label}</Text>{right}
      </View>
      {note ? <Text style={{ fontSize: 12, color: c.slate }}>{note}</Text> : null}
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: c.salt, paddingTop: insets.top }}>
      <OfflineBanner />
      <ScrollView contentContainerStyle={{ padding: 20, gap: 16, paddingBottom: 120 }}>
        <View style={{ flexDirection: 'row', gap: 14, alignItems: 'center' }}>
          <View style={{ width: 58, height: 58, borderRadius: 29, backgroundColor: c.foam, alignItems: 'center', justifyContent: 'center' }}>
            <Text variant="display" style={{ fontSize: 20 }}>{initials}</Text>
          </View>
          <View>
            <Text variant="semi" style={{ fontSize: 18 }}>{name}</Text>
            {session && <Text style={{ fontSize: 13, color: c.slate }}>{t('profile.since', { d: new Date(session.createdAt).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' }) })}</Text>}
          </View>
        </View>
        {session?.isGuest && <Button label={t('profile.signIn')} onPress={async () => { await backend.signOut(); await refreshSession(); }} />}

        <View style={{ flexDirection: 'row', backgroundColor: '#fff', borderRadius: 16 }}>
          {[[t('profile.reports'), myReports.length], [t('profile.cleared'), cleared], [t('profile.bottles'), bottles]].map(([l, v], i) => (
            <View key={i} style={{ flex: 1, padding: 14, borderStartWidth: i ? 1 : 0, borderStartColor: c.line }}>
              <Text variant="display" style={{ fontSize: 22 }}>{String(v)}</Text>
              <Text style={{ fontSize: 12, color: c.slate }}>{String(l)}</Text>
            </View>
          ))}
        </View>

        <View style={{ backgroundColor: '#fff', borderRadius: 16, overflow: 'hidden' }}>
          <Row label={t('profile.language')} right={
            <View style={{ flexDirection: 'row', backgroundColor: c.salt, borderRadius: 999, padding: 3 }}>
              {(['en', 'ar'] as const).map((l) => (
                <Pressable key={l} onPress={() => switchLang(l)} style={{ paddingHorizontal: 14, paddingVertical: 5, borderRadius: 999, backgroundColor: (l === 'ar') === ar ? c.ink : 'transparent' }}>
                  <Text style={{ color: (l === 'ar') === ar ? '#fff' : c.ink, fontSize: 13 }}>{l === 'en' ? 'EN' : 'عربي'}</Text>
                </Pressable>
              ))}
            </View>
          } />
        </View>

        <View style={{ backgroundColor: '#fff', borderRadius: 16, overflow: 'hidden' }}>
          <Row label="UAE PASS" right={<ConceptTag />} note={t('welcome.uaepassSheet')} />
          <Row label={t('profile.blurFaces')} right={<Switch value={false} disabled />} note={t('profile.blurSoon')} />
          <Row label={t('profile.openData')} right={<Switch value={openData} onValueChange={setOpenData} trackColor={{ true: c.lagoon }} />} note={t('profile.openDataNote')} />
        </View>

        {backend.mode === 'demo' && (
          <View style={{ backgroundColor: '#fff', borderRadius: 16, padding: 14, gap: 10 }}>
            <Text variant="semi">{t('profile.demo')}</Text>
            <Text style={{ fontSize: 13, color: c.slate }}>{t('profile.demoAi')}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {(Object.keys(DEMO_AI_PRESETS) as DemoPreset[]).map((p) => (
                <Pressable key={p} onPress={() => { setPreset(p); backend.setDemoPreset?.(p); }} style={{ borderWidth: 1, borderColor: preset === p ? c.lagoon : c.line, backgroundColor: preset === p ? c.foamTint : '#fff', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 }}>
                  <Text style={{ fontSize: 13 }}>{p}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        )}

        <Button kind="danger" label={t('profile.signOut')} onPress={async () => { await backend.signOut(); await refreshSession(); }} />
      </ScrollView>
    </View>
  );
}
