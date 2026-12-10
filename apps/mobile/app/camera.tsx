import { useEffect, useRef, useState } from 'react';
import { Image, Linking, Pressable, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import * as Haptics from 'expo-haptics';
import { Image as ImageIcon, LocateFixed, RefreshCcw, X, Zap, ZapOff } from 'lucide-react-native';
import { theme } from '@broomup/shared';
import { t } from '../src/i18n';
import { compressAndPersist } from '../src/lib/photo';
import { queue, useStore } from '../src/lib/store';
import { Button, Text } from '../src/components/ui';

const c = theme.colors;
const round = { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(13,46,54,.55)', alignItems: 'center', justifyContent: 'center' } as const;

/** Design A3. Photo + GPS are stored locally first (offline queue), always. */
export default function Camera() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { submitCapture } = useStore();
  const [perm, requestPerm] = useCameraPermissions();
  const cam = useRef<CameraView>(null);
  const [fix, setFix] = useState<Location.LocationObject | null>(null);
  const [torch, setTorch] = useState(false);
  const [facing, setFacing] = useState<'back' | 'front'>('back');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [lastThumb, setLastThumb] = useState<string | null>(null);

  useEffect(() => { if (perm && !perm.granted && perm.canAskAgain) requestPerm(); }, [perm, requestPerm]);
  // Gallery thumbnail: last photo this app captured (reading the whole camera roll needs an extra permission)
  useEffect(() => {
    queue.list().then((items) => setLastThumb(items[items.length - 1]?.photoUri ?? null)).catch(() => undefined);
  }, []);
  useEffect(() => {
    let sub: Location.LocationSubscription | null = null;
    (async () => {
      const p = await Location.requestForegroundPermissionsAsync();
      if (p.status !== 'granted') return;
      sub = await Location.watchPositionAsync({ accuracy: Location.Accuracy.High, distanceInterval: 2 }, setFix);
    })();
    return () => sub?.remove();
  }, []);

  const currentFix = async () => fix ?? (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }).catch(() => null)) ?? (await Location.getLastKnownPositionAsync());

  const finish = async (uri: string, w: number | undefined, h: number | undefined, lat: number, lng: number, accuracy: number | null, capturedAt?: string) => {
    const photoUri = await compressAndPersist(uri, w, h);
    const localId = await submitCapture({ photoUri, lat, lng, accuracy, capturedAt });
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
    router.replace({ pathname: '/confirm', params: { localId } });
  };

  const shoot = async () => {
    if (!cam.current || busy) return;
    setBusy(true); setErr(null);
    try {
      const pic = await cam.current.takePictureAsync({ quality: 0.7, exif: false });
      const loc = await currentFix(); // read location at capture time, not from EXIF
      if (!pic) throw new Error('no photo');
      if (!loc) throw new Error(t('home.turnOn'));
      await finish(pic.uri, pic.width, pic.height, loc.coords.latitude, loc.coords.longitude, loc.coords.accuracy ?? null);
    } catch (e) {
      setErr((e as Error).message || t('camera.error'));
      setBusy(false);
    }
  };

  const fromGallery = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], exif: true, quality: 1 });
    if (res.canceled || !res.assets[0]) return;
    const a = res.assets[0];
    setBusy(true);
    const ex = (a.exif ?? {}) as Record<string, number | string | undefined>;
    let lat = typeof ex.GPSLatitude === 'number' ? ex.GPSLatitude : null;
    let lng = typeof ex.GPSLongitude === 'number' ? ex.GPSLongitude : null;
    if (lat != null && ex.GPSLatitudeRef === 'S') lat = -lat;
    if (lng != null && ex.GPSLongitudeRef === 'W') lng = -lng;
    if (lat == null || lng == null) {
      // TODO(design A3): "Where was this?" map picker. MVP falls back to the current location.
      setErr(t('camera.noGps'));
      const loc = await currentFix();
      if (!loc) { setBusy(false); return; }
      lat = loc.coords.latitude; lng = loc.coords.longitude;
    }
    await finish(a.uri, a.width, a.height, lat, lng, null);
  };

  if (perm && !perm.granted) {
    return (
      <View style={{ flex: 1, backgroundColor: c.ink, justifyContent: 'center', padding: 24, gap: 16 }}>
        <Text style={{ color: '#fff', fontSize: 17 }}>{t('camera.denied')}</Text>
        <Button label={t('home.openSettings')} onPress={() => (perm.canAskAgain ? requestPerm() : Linking.openSettings())} />
        <Button kind="secondary" label={t('cancel')} onPress={() => router.back()} />
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      <CameraView ref={cam} style={{ flex: 1 }} facing={facing} enableTorch={torch} onMountError={() => setErr(t('camera.error'))} />
      <View style={{ position: 'absolute', top: insets.top + 8, start: 16, end: 16, flexDirection: 'row', justifyContent: 'space-between' }}>
        <Pressable style={round} onPress={() => router.back()} accessibilityLabel={t('cancel')}><X size={20} color="#fff" /></Pressable>
        <Pressable style={round} onPress={() => setTorch(!torch)} accessibilityLabel="Flash">{torch ? <Zap size={20} color={c.foam} /> : <ZapOff size={20} color="#fff" />}</Pressable>
      </View>
      <View style={{ position: 'absolute', top: insets.top + 96, alignSelf: 'center', backgroundColor: 'rgba(13,46,54,.55)', borderRadius: 999, paddingHorizontal: 14, paddingVertical: 6 }}>
        <Text style={{ color: '#fff', fontSize: 13 }}>{err ?? t('camera.hint')}</Text>
      </View>
      {/* guide frame: four corner brackets */}
      <View pointerEvents="none" style={{ position: 'absolute', top: '28%', start: 30, end: 30, height: 260 }}>
        {[{ top: 0, start: 0, borderTopWidth: 3, borderStartWidth: 3 }, { top: 0, end: 0, borderTopWidth: 3, borderEndWidth: 3 }, { bottom: 0, start: 0, borderBottomWidth: 3, borderStartWidth: 3 }, { bottom: 0, end: 0, borderBottomWidth: 3, borderEndWidth: 3 }].map((s, i) => (
          <View key={i} style={{ position: 'absolute', width: 28, height: 28, borderColor: '#fff', ...s }} />
        ))}
      </View>
      <View style={{ position: 'absolute', top: '28%', marginTop: 272, alignSelf: 'center', flexDirection: 'row', gap: 6, alignItems: 'center', backgroundColor: 'rgba(13,46,54,.55)', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 5 }}>
        <LocateFixed size={14} color={fix ? c.foam : c.mist} />
        <Text style={{ color: '#fff', fontSize: 12 }}>{fix ? t('camera.gpsLocked', { m: Math.round(fix.coords.accuracy ?? 0) }) : t('camera.gpsFinding')}</Text>
      </View>
      {/* Bottom tray: gradient into solid ink so the preview never shows behind the controls */}
      <View style={{ position: 'absolute', bottom: 0, start: 0, end: 0 }}>
        <Svg width="100%" height={48} preserveAspectRatio="none" viewBox="0 0 10 48">
          <Defs>
            <LinearGradient id="tray" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={c.ink} stopOpacity="0" />
              <Stop offset="1" stopColor={c.ink} stopOpacity="1" />
            </LinearGradient>
          </Defs>
          <Rect x="0" y="0" width="10" height="48" fill="url(#tray)" />
        </Svg>
        <View style={{ backgroundColor: c.ink, paddingBottom: insets.bottom + 16, paddingHorizontal: 24, gap: 16 }}>
          {/* 3 columns: gallery thumb | shutter | switch camera */}
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <View style={{ flex: 1, alignItems: 'flex-start' }}>
              <Pressable onPress={fromGallery} accessibilityLabel={t('camera.gallery')} style={{ width: 46, height: 46, borderRadius: 10, borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.6)', backgroundColor: c.ink2, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
                {lastThumb ? <Image source={{ uri: lastThumb }} style={{ width: '100%', height: '100%' }} /> : <ImageIcon size={20} color="#fff" />}
              </Pressable>
            </View>
            <Pressable onPress={shoot} disabled={busy} accessibilityLabel="Shutter" style={{ width: 78, height: 78, borderRadius: 39, borderWidth: 4, borderColor: '#fff', alignItems: 'center', justifyContent: 'center', opacity: busy ? 0.5 : 1 }}>
              <View style={{ width: 62, height: 62, borderRadius: 31, backgroundColor: c.foam }} />
            </Pressable>
            <View style={{ flex: 1, alignItems: 'flex-end' }}>
              <Pressable onPress={() => setFacing(facing === 'back' ? 'front' : 'back')} accessibilityLabel="Switch camera" style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: 'rgba(255,255,255,0.15)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.5)', alignItems: 'center', justifyContent: 'center' }}>
                <RefreshCcw size={20} color="#fff" />
              </Pressable>
            </View>
          </View>
          {/* modes: Photo and Gallery only */}
          <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 32 }}>
            <Text variant="semi" numberOfLines={1} style={{ color: c.foam, fontSize: 14 }}>{t('camera.photo')}</Text>
            <Pressable onPress={fromGallery} hitSlop={10}><Text numberOfLines={1} style={{ color: '#fff', fontSize: 14 }}>{t('camera.gallery')}</Text></Pressable>
          </View>
        </View>
      </View>
    </View>
  );
}
