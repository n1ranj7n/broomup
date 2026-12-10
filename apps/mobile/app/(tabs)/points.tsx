import { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path, Rect } from 'react-native-svg';
import { Coffee, Droplets, Recycle, ShoppingBasket } from 'lucide-react-native';
import { canRedeem, theme } from '@broomup/shared';
import type { Redemption, Reward } from '@broomup/shared';
import { isArabic, t } from '../../src/i18n';
import { backend } from '../../src/lib/backend';
import { useStore } from '../../src/lib/store';
import { Button, ConceptTag, OfflineBanner, Text } from '../../src/components/ui';

const c = theme.colors;
const ICONS: Record<string, typeof Coffee> = { 'Ma Hawa': Droplets, ZOOM: Coffee, Carrefour: ShoppingBasket, 'Tadweer Rewards': Recycle };
const REASON: Record<string, string> = { report_verified: 'Report verified', report_cleared: 'Report cleared', bottles_confirmed: 'Bottles confirmed by crew', report_rejected_clawback: 'Report not actionable', redemption: 'Reward redeemed', bonus: 'Bonus' };

/** Design A7: wallet card, reward tiles (all Concept), ledger, redeem sheet. */
export default function Points() {
  const insets = useSafeAreaInsets();
  const { balance, ledger, session, online, refresh } = useStore();
  const [rewards, setRewards] = useState<Reward[]>([]);
  const [flipped, setFlipped] = useState(false);
  const [picked, setPicked] = useState<Reward | null>(null);
  const [done, setDone] = useState<Redemption | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const ar = isArabic();
  useEffect(() => { backend.rewards().then(setRewards).catch(() => undefined); }, []);

  const redeem = async () => {
    if (!picked) return;
    setBusy(true); setErr(null);
    try { setDone(await backend.redeem(picked.id)); await refresh(); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.salt, paddingTop: insets.top }}>
      <OfflineBanner />
      <ScrollView contentContainerStyle={{ padding: 20, gap: 16, paddingBottom: 120 }}>
        <Text variant="display" style={{ fontSize: 22 }}>{t('points.title')}</Text>
        <Pressable onPress={() => setFlipped(!flipped)} style={{ height: 156, borderRadius: 24, backgroundColor: c.ink, padding: 18, overflow: 'hidden' }}>
          <Svg width="120%" height={80} style={{ position: 'absolute', bottom: 0, start: 0 }} viewBox="0 0 400 80">
            {[0, 1, 2, 3].map((i) => <Path key={i} d={`M0,${20 + i * 14} C80,${8 + i * 14} 160,${34 + i * 14} 240,${20 + i * 14} C320,${6 + i * 14} 360,${30 + i * 14} 400,${18 + i * 14}`} stroke={c.ink2} strokeWidth={2} fill="none" />)}
          </Svg>
          {flipped ? (
            <View style={{ flex: 1, flexDirection: 'row', gap: 14, alignItems: 'center' }}>
              <Svg width={92} height={92} viewBox="0 0 7 7">
                <Rect width={7} height={7} fill="#fff" />
                {[[0, 0], [0, 4], [4, 0], [2, 2], [3, 3], [5, 5], [1, 5], [5, 2], [3, 6], [6, 3]].map(([x, y], i) => <Rect key={i} x={x} y={y} width={x === 0 || x === 4 ? 3 : 1} height={x === 0 || x === 4 ? (y === 0 || y === 4 ? 3 : 1) : 1} fill={c.ink} />)}
              </Svg>
              <Text style={{ color: '#fff', flex: 1, fontSize: 13 }}>{t('points.qr')}</Text>
            </View>
          ) : (
            <>
              <Text style={{ color: c.mist, fontSize: 13 }}>{t('points.card')}</Text>
              <Text variant="display" style={{ color: '#fff', fontSize: 42 }}>{session?.isGuest ? '-' : String(balance)}</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 'auto' }}>
                <Text style={{ color: c.mist, fontSize: 13 }}>{t('points.showAtTill')}</Text>
                <View style={{ borderWidth: 1, borderColor: c.mist, borderRadius: 6, paddingHorizontal: 6 }}><Text style={{ color: c.mist, fontSize: 11 }}>{t('concept')}</Text></View>
              </View>
            </>
          )}
        </Pressable>
        {session?.isGuest ? <Text style={{ color: c.slate }}>{t('points.guest')}</Text> : balance === 0 ? <Text style={{ color: c.slate }}>{t('points.zero')}</Text> : null}

        <Text variant="semi" style={{ fontSize: 16 }}>{t('points.spend')}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          {rewards.map((r) => {
            const Icon = ICONS[r.partner] ?? Recycle;
            const short = r.cost_points - balance;
            const dashed = !r.active;
            return (
              <Pressable key={r.id} disabled={!r.active || session?.isGuest} onPress={() => { setPicked(r); setDone(null); setErr(null); }} style={{ width: '48%', backgroundColor: '#fff', borderRadius: 14, padding: 12, gap: 6, borderWidth: dashed ? 1.5 : 0, borderStyle: 'dashed', borderColor: c.mist }}>
                <View style={{ width: 30, height: 30, borderRadius: 8, backgroundColor: c.foamTint, alignItems: 'center', justifyContent: 'center' }}><Icon size={16} color={c.lagoonDeep} /></View>
                <Text variant="semi" style={{ fontSize: 12.5 }} numberOfLines={2}>{ar ? r.title_ar : r.title_en}</Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Text variant="displaySemi" style={{ fontSize: 13, color: short > 0 ? c.slate : c.lagoonDeep }}>{r.active ? `${r.cost_points} pts` : ''}</Text>
                  <ConceptTag />
                </View>
                {r.active && short > 0 && <Text style={{ fontSize: 11, color: c.slate }}>{t('points.more', { n: short })}</Text>}
              </Pressable>
            );
          })}
        </View>

        <Text variant="semi" style={{ fontSize: 16 }}>{t('points.recent')}</Text>
        <View style={{ backgroundColor: '#fff', borderRadius: 16 }}>
          {ledger.slice(0, 12).map((e, i) => (
            <View key={e.id} style={{ flexDirection: 'row', justifyContent: 'space-between', padding: 12, borderTopWidth: i ? 1 : 0, borderTopColor: c.line }}>
              <Text style={{ fontSize: 14 }}>{REASON[e.reason] ?? e.reason}</Text>
              <Text variant="displaySemi" style={{ color: e.points > 0 ? theme.severity.minor.text : c.slate }}>{e.points > 0 ? `+${e.points}` : e.points}</Text>
            </View>
          ))}
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 12, borderTopWidth: 1, borderTopColor: c.line }}>
            <Text style={{ fontSize: 14, color: c.slate }}>{t('points.tamm')}</Text>
            <ConceptTag />
          </View>
        </View>
        <Text style={{ fontSize: 12, color: c.slate }}>{t('points.how')}</Text>
      </ScrollView>

      <Modal transparent visible={!!picked} animationType="slide" onRequestClose={() => setPicked(null)}>
        <Pressable style={{ flex: 1, backgroundColor: 'rgba(13,46,54,.4)' }} onPress={() => setPicked(null)} />
        {picked && (
          <View style={{ backgroundColor: '#fff', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 22, gap: 12, paddingBottom: insets.bottom + 22 }}>
            <Text variant="display" style={{ fontSize: 20 }}>{ar ? picked.title_ar : picked.title_en}</Text>
            <Text style={{ color: c.slate }}>{picked.partner} · {picked.description}</Text>
            {done ? (
              <>
                <Text variant="semi">{t('points.redeemed')}</Text>
                <Text variant="display" style={{ fontSize: 26, letterSpacing: 2 }}>{done.code}</Text>
                <Button label={t('points.close')} onPress={() => setPicked(null)} />
              </>
            ) : (
              <>
                <Text>{t('points.balanceAfter', { n: balance - picked.cost_points })}</Text>
                <Button label={t('points.redeem', { n: picked.cost_points })} loading={busy} disabled={!online || !canRedeem(balance, picked).ok} onPress={redeem} />
                {!online && <Text style={{ color: c.warning }}>{t('points.offline')}</Text>}
                {err && <Text style={{ color: c.danger }}>{err}</Text>}
              </>
            )}
            <Text style={{ fontSize: 12, color: c.slate }}>{t('points.demoOnly')}</Text>
          </View>
        )}
      </Modal>
    </View>
  );
}
