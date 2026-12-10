import { useEffect, useMemo, useState } from 'react';
import { Image, Modal, Pressable, ScrollView, TextInput, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ChevronLeft, Clock, Hand, MapPin, Minus, Pencil, Plus, ScanLine, Send, Sparkles } from 'lucide-react-native';
import { CATEGORIES, CATEGORY_LABELS, POINTS, isHazard, severityKey, theme } from '@broomup/shared';
import type { Category } from '@broomup/shared';
import { isArabic, ltr, t } from '../src/i18n';
import { backend, type Edits } from '../src/lib/backend';
import { useStore } from '../src/lib/store';
import { Button, SeverityChip, SeverityShape, Text } from '../src/components/ui';

const c = theme.colors;
const SEV_LEVELS: Array<{ key: 'minor' | 'moderate' | 'serious' | 'hazard'; value: number }> = [
  { key: 'minor', value: 2 }, { key: 'moderate', value: 3 }, { key: 'serious', value: 4 }, { key: 'hazard', value: 5 },
];
const coords = (lat: number, lng: number) => `${Math.abs(lat).toFixed(4)}° ${lat >= 0 ? 'N' : 'S'}, ${Math.abs(lng).toFixed(4)}° ${lng >= 0 ? 'E' : 'W'}`;

/** Design A4: AI check and confirm (human-in-the-loop). */
export default function Confirm() {
  const { localId } = useLocalSearchParams<{ localId: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { analysis, pending, session, online, refresh } = useStore();
  const ar = isArabic();
  const [photo, setPhoto] = useState<{ uri: string; lat: number; lng: number; at: string } | null>(null);
  const [edits, setEdits] = useState<Edits>({});
  const [editOpen, setEditOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const [waitedLong, setWaitedLong] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [autoOpened, setAutoOpened] = useState(false);

  const st = analysis[localId ?? ''];
  useEffect(() => {
    const item = pending.find((p) => p.localId === localId);
    if (item && !photo) setPhoto({ uri: item.photoUri, lat: item.lat, lng: item.lng, at: item.capturedAt ?? item.createdAt });
  }, [pending, localId, photo]);
  useEffect(() => { const tm = setTimeout(() => setWaitedLong(true), 3000); return () => clearTimeout(tm); }, []);

  const ai = st?.phase === 'done' ? st.result.classification : null;
  const lowConfidence = ai != null && ai.confidence < 0.5;
  const notPollution = ai?.category === 'none';
  const category: Category = edits.category ?? (lowConfidence ? 'other' : ai?.category ?? 'other');
  const severity = edits.severity ?? ai?.severity ?? 2;
  const bottles = edits.bottle_count ?? ai?.bottle_count ?? 0;
  const edited = Object.keys(edits).length > 0;

  // Low confidence: type defaults to Other and the edit sheet opens automatically (design A4)
  useEffect(() => { if (lowConfidence && !autoOpened) { setEditOpen(true); setAutoOpened(true); } }, [lowConfidence, autoOpened]);

  const reportId = st && 'reportId' in st ? st.reportId : undefined;
  const offline = st?.phase === 'queued' || (!online && !reportId);
  const kicker = st?.phase === 'done' ? t('confirm.checked', { s: st.seconds }) : offline ? t('confirm.offline') : st?.phase === 'error' ? t('confirm.error') : t('confirm.checking');
  const title = !ai ? (st?.phase === 'done' || st?.phase === 'error' || offline ? t('queued.unchecked') : null) : notPollution ? t('confirm.notPollution') : lowConfidence ? t('confirm.unsure') : ai.description;

  const send = async () => {
    setErr(null);
    if (offline || !reportId) {
      if (offline) { router.replace({ pathname: '/queued', params: { localId } }); return; }
      setSending(true); // still uploading: wait for it (the effect below fires send again)
      return;
    }
    setSending(true);
    try {
      const finalEdits: Edits = { ...edits };
      if (lowConfidence && !edits.category) finalEdits.category = 'other';
      await backend.confirm(reportId, finalEdits);
      await refresh();
      router.replace({ pathname: '/report/[id]', params: { id: reportId, sent: '1' } });
    } catch (e) {
      setErr(t('confirm.error'));
      setSending(false);
    }
  };
  // If Send was tapped while uploading, continue as soon as the upload lands.
  useEffect(() => { if (sending && reportId && !err) send(); /* eslint-disable-line */ }, [reportId]);

  const items = useMemo(() => {
    const rows: Array<{ label: string; count: number | string; conf?: number }> = [];
    if (ai && ai.category !== 'none' && ai.category !== 'plastic_bottles') rows.push({ label: CATEGORY_LABELS[category][ar ? 'ar' : 'en'], count: ai.estimated_volume ?? '', conf: ai.confidence });
    rows.push({ label: t('confirm.bottles'), count: bottles, conf: ai?.category === 'plastic_bottles' ? ai.confidence : undefined }); // always shown (sponsor KPI)
    return rows;
  }, [ai, category, bottles, ar]);

  return (
    <View style={{ flex: 1, backgroundColor: c.salt }}>
      <View style={{ height: 236 + insets.top, backgroundColor: c.ink }}>
        {photo && <Image source={{ uri: photo.uri }} style={{ width: '100%', height: '100%' }} resizeMode="cover" />}
        <Pressable onPress={() => router.back()} style={{ position: 'absolute', top: insets.top + 8, start: 14, width: 36, height: 36, borderRadius: 18, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' }}>
          <ChevronLeft size={20} color={c.ink} style={{ transform: [{ scaleX: ar ? -1 : 1 }] }} />
        </Pressable>
      </View>
      <ScrollView style={{ marginTop: -22, backgroundColor: '#fff', borderTopLeftRadius: 22, borderTopRightRadius: 22 }} contentContainerStyle={{ padding: 18, gap: 12, paddingBottom: 140 }}>
        <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
          <ScanLine size={15} color={c.lagoonDeep} />
          <Text style={{ fontSize: 13, color: c.lagoonDeep }}>{kicker}</Text>
        </View>
        {title ? <Text variant="display" style={{ fontSize: 22 }}>{title}</Text> : <View style={{ height: 26, width: '70%', backgroundColor: c.line, borderRadius: 8 }} />}
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          {(ai || edited) && !notPollution && <SeverityChip severity={severity} category={category} />}
          {photo && (
            <View style={{ flexDirection: 'row', gap: 4, alignItems: 'center', backgroundColor: c.salt, borderRadius: 6, paddingHorizontal: 7, paddingVertical: 2 }}>
              <Clock size={12} color={c.slate} /><Text style={{ fontSize: 12, color: c.slate }}>{new Date(photo.at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</Text>
            </View>
          )}
          {edited && <Text style={{ fontSize: 12, color: c.lagoonDeep }}>{t('confirm.editedByYou')}</Text>}
          {isHazard(category, severity) && (ai || edited) && (
            <View style={{ flexDirection: 'row', gap: 4, alignItems: 'center', backgroundColor: theme.severity.hazard.tint, borderRadius: 6, paddingHorizontal: 7, paddingVertical: 2 }}>
              <Hand size={12} color={theme.severity.hazard.text} /><Text style={{ fontSize: 12, color: theme.severity.hazard.text }}>{t('confirm.dontTouch')}</Text>
            </View>
          )}
        </View>

        {st?.phase === 'uploading' || st?.phase === 'analyzing' ? (
          <View style={{ gap: 8 }}>{[0, 1].map((i) => <View key={i} style={{ height: 40, backgroundColor: c.line, borderRadius: 10 }} />)}</View>
        ) : (
          <View style={{ borderWidth: 1, borderColor: c.line, borderRadius: 14 }}>
            {items.map((row, i) => (
              <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderTopWidth: i ? 1 : 0, borderTopColor: c.line }}>
                <View style={{ width: 28, height: 28, borderRadius: 8, backgroundColor: c.foamTint }} />
                <Text style={{ flex: 1 }}>{row.label}</Text>
                <Text variant="displaySemi" style={{ fontSize: 16 }}>{String(row.count)}</Text>
                {row.conf != null && <Text style={{ fontSize: 12, color: c.slate }}>{Math.round(row.conf * 100)}%</Text>}
              </View>
            ))}
          </View>
        )}

        {photo && (
          <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
            <MapPin size={15} color={c.lagoon} />
            <Text style={{ fontSize: 13, color: c.slate }}>{ltr(coords(photo.lat, photo.lng))}</Text>
          </View>
        )}
        <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
          <Sparkles size={14} color={c.slate} />
          <Text style={{ fontSize: 12, color: c.slate }}>{session?.isGuest ? t('confirm.pointsGuest') : t('confirm.points', { n: POINTS.VERIFIED })}</Text>
        </View>
        {isHazard(category, severity) && (ai || edited) && <Text style={{ fontSize: 13, color: theme.severity.hazard.text }}>{t('confirm.hazard')}</Text>}
        {err && <Text style={{ color: c.danger }}>{err}</Text>}
      </ScrollView>

      <View style={{ position: 'absolute', bottom: 0, start: 0, end: 0, flexDirection: 'row', gap: 10, padding: 22, paddingBottom: insets.bottom + 16, backgroundColor: '#fff', borderTopWidth: 1, borderTopColor: c.line }}>
        {notPollution ? (
          <>
            <Button kind="secondary" label={t('confirm.retake')} onPress={() => router.replace('/camera')} style={{ flex: 1 }} />
            <Button label={t('confirm.sendAnyway')} onPress={send} loading={sending} style={{ flex: 1 }} />
          </>
        ) : (
          <>
            <Pressable onPress={() => setEditOpen(true)} accessibilityLabel={t('confirm.edit')} style={{ width: 52, height: 52, borderRadius: 14, borderWidth: 1, borderColor: c.line, alignItems: 'center', justifyContent: 'center' }}>
              <Pencil size={20} color={c.ink} />
            </Pressable>
            <Button
              label={st?.phase === 'analyzing' && waitedLong ? t('confirm.sendNoAi') : t('confirm.send')}
              icon={<Send size={18} color="#fff" style={{ transform: [{ scaleX: ar ? -1 : 1 }] }} />}
              onPress={send}
              loading={sending}
              disabled={!offline && (st?.phase === 'uploading' || (st?.phase === 'analyzing' && !waitedLong)) && !sending}
              style={{ flex: 1 }}
            />
          </>
        )}
      </View>

      <EditSheet
        visible={editOpen}
        onClose={() => setEditOpen(false)}
        value={{ category, severity, bottle_count: bottles, note: edits.note ?? '' }}
        onSave={(v) => { setEdits(v); setEditOpen(false); }}
      />
    </View>
  );
}

function EditSheet({ visible, onClose, value, onSave }: { visible: boolean; onClose: () => void; value: Required<Edits>; onSave: (v: Edits) => void }) {
  const insets = useSafeAreaInsets();
  const [v, setV] = useState(value);
  useEffect(() => { if (visible) setV(value); }, [visible]); // eslint-disable-line
  const ar = isArabic();
  return (
    <Modal transparent visible={visible} animationType="slide" onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: 'rgba(13,46,54,.4)' }} onPress={onClose} />
      <View style={{ backgroundColor: '#fff', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, gap: 12, paddingBottom: insets.bottom + 20 }}>
        <Text variant="display" style={{ fontSize: 20 }}>{t('edit.title')}</Text>
        <Text variant="semi">{t('edit.type')}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {CATEGORIES.filter((k) => k !== 'none').map((k) => (
            <Pressable key={k} onPress={() => setV({ ...v, category: k })} style={{ borderWidth: 1, borderColor: v.category === k ? c.lagoon : c.line, backgroundColor: v.category === k ? c.foamTint : '#fff', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7 }}>
              <Text style={{ fontSize: 13 }}>{CATEGORY_LABELS[k][ar ? 'ar' : 'en']}</Text>
            </Pressable>
          ))}
        </View>
        <Text variant="semi">{t('edit.severity')}</Text>
        <View style={{ flexDirection: 'row', backgroundColor: c.salt, borderRadius: 999, padding: 3 }}>
          {SEV_LEVELS.map((l) => {
            const on = severityKey(v.severity, v.category) === l.key || (l.key === 'minor' && v.severity <= 2 && severityKey(v.severity, v.category) === 'minor');
            return (
              <Pressable key={l.key} onPress={() => setV({ ...v, severity: l.value })} style={{ flex: 1, flexDirection: 'row', gap: 4, alignItems: 'center', justifyContent: 'center', paddingVertical: 8, borderRadius: 999, backgroundColor: on ? c.ink : 'transparent' }}>
                <SeverityShape severity={l.value} size={12} />
                <Text style={{ fontSize: 12, color: on ? '#fff' : c.ink }}>{ar ? theme.severity[l.key].labelAr : theme.severity[l.key].label}</Text>
              </Pressable>
            );
          })}
        </View>
        <Text variant="semi">{t('edit.bottles')}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
          <Pressable onPress={() => setV({ ...v, bottle_count: Math.max(0, v.bottle_count - 1) })} style={stepper}><Minus size={18} color={c.ink} /></Pressable>
          <Text variant="display" style={{ fontSize: 22, minWidth: 40, textAlign: 'center' }}>{String(v.bottle_count)}</Text>
          <Pressable onPress={() => setV({ ...v, bottle_count: v.bottle_count + 1 })} style={stepper}><Plus size={18} color={c.ink} /></Pressable>
        </View>
        <Text variant="semi">{t('edit.note')}</Text>
        <TextInput value={v.note} onChangeText={(note) => setV({ ...v, note })} maxLength={200} placeholder={t('edit.notePlaceholder')} style={{ borderWidth: 1, borderColor: c.line, borderRadius: 10, padding: 10, fontFamily: theme.fontFamiliesNative.body, textAlign: ar ? 'right' : 'left' }} />
        <Button label={t('edit.save')} onPress={() => onSave({ category: v.category, severity: v.severity, bottle_count: v.bottle_count, ...(v.note ? { note: v.note } : {}) })} />
      </View>
    </Modal>
  );
}

const stepper = { width: 44, height: 44, borderRadius: 22, borderWidth: 1, borderColor: c.line, alignItems: 'center', justifyContent: 'center' } as const;
