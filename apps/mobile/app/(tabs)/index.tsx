import { useCallback, useEffect, useMemo, useState } from 'react';
import { FlatList, Linking, Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import MapView, { Marker } from 'react-native-maps';
import * as Location from 'expo-location';
import { LocateFixed, MapPin } from 'lucide-react-native';
import { CATEGORY_LABELS, STATUS_LABELS, haversineKm, regionFor, theme } from '@broomup/shared';
import { isArabic, t } from '../../src/i18n';
import { backend, type NearbyReport } from '../../src/lib/backend';
import { OfflineBanner, SeverityChip, SeverityShape, Text } from '../../src/components/ui';

const c = theme.colors;
const MIRFA = { latitude: 24.1003, longitude: 53.4335 }; // design: centre on Al Mirfa Beach when location is denied
const REGION_NAMES: Record<string, string> = { dubai: 'Dubai', abu_dhabi_city: 'Abu Dhabi', al_dhafra: 'Al Dhafra', northern_emirates: 'Northern Emirates', other: 'UAE' };

/** Design A2: map + "Nearby, last 24 hours" sheet. (Clusters/heat are dashboard-only in the MVP.) */
export default function Home() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [me, setMe] = useState<{ latitude: number; longitude: number } | null>(null);
  const [denied, setDenied] = useState(false);
  const [items, setItems] = useState<NearbyReport[] | null>(null);
  const [map, setMap] = useState<MapView | null>(null);
  const ar = isArabic();

  const load = useCallback(async (p: { latitude: number; longitude: number }) => {
    try { setItems(await backend.nearby(p.latitude, p.longitude, 5)); } catch { setItems((x) => x ?? []); }
  }, []);

  useEffect(() => {
    (async () => {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (perm.status !== 'granted') { setDenied(true); load(MIRFA); return; }
      const pos = (await Location.getLastKnownPositionAsync()) ?? (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
      const p = { latitude: pos.coords.latitude, longitude: pos.coords.longitude };
      setMe(p);
      load(p);
    })();
  }, [load]);

  const center = me ?? MIRFA;
  const sorted = useMemo(() => (items ?? []).map((r) => ({ ...r, km: haversineKm(center.latitude, center.longitude, r.lat, r.lng) })).sort((a, b) => a.km - b.km), [items, center]);
  const near = sorted.filter((r) => r.km <= 5 || backend.mode === 'demo').slice(0, 30);

  return (
    <View style={{ flex: 1 }}>
      <MapView
        ref={setMap}
        style={{ flex: 1 }}
        initialRegion={{ ...center, latitudeDelta: 0.05, longitudeDelta: 0.05 }}
        showsUserLocation={!!me}
        showsMyLocationButton={false}
      >
        {near.map((r) => (
          <Marker key={r.id} coordinate={{ latitude: r.lat, longitude: r.lng }} onCalloutPress={() => router.push(`/report/${r.id}`)} title={r.ref_code} description={r.category ? CATEGORY_LABELS[r.category][ar ? 'ar' : 'en'] : ''}>
            <SeverityShape severity={r.severity} category={r.category} size={22} />
          </Marker>
        ))}
      </MapView>

      <View style={{ position: 'absolute', top: insets.top + 8, start: 12, end: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start', backgroundColor: '#fff', borderRadius: 999, paddingHorizontal: 14, paddingVertical: 10, ...theme.shadows.float.rn }}>
          <MapPin size={16} color={c.lagoon} />
          <Text variant="medium">{denied ? t('home.locationOff') : REGION_NAMES[regionFor(center.latitude, center.longitude)]}</Text>
        </View>
        <View style={{ marginTop: 8 }}><OfflineBanner /></View>
      </View>

      <Pressable
        onPress={() => me && map?.animateToRegion({ ...me, latitudeDelta: 0.03, longitudeDelta: 0.03 })}
        style={{ position: 'absolute', end: 14, bottom: 300, width: 44, height: 44, borderRadius: 22, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', ...theme.shadows.float.rn }}
        accessibilityLabel="Locate me"
      >
        <LocateFixed size={20} color={c.ink} />
      </Pressable>

      <View style={{ height: 280, backgroundColor: '#fff', borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingTop: 10, ...theme.shadows.sheet.rn }}>
        <View style={{ width: 40, height: 4, borderRadius: 2, backgroundColor: c.line, alignSelf: 'center', marginBottom: 8 }} />
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 20, marginBottom: 6 }}>
          <Text variant="semi" style={{ fontSize: 16 }}>{denied ? t('home.turnOn') : t('home.nearby')}</Text>
          <Text style={{ color: c.slate }}>{t('home.count', { n: near.length })}</Text>
        </View>
        {denied && <Pressable onPress={() => Linking.openSettings()} style={{ paddingHorizontal: 20 }}><Text style={{ color: c.lagoon }}>{t('home.openSettings')}</Text></Pressable>}
        {items === null ? (
          <View style={{ padding: 20, gap: 10 }}>{[0, 1].map((i) => <View key={i} style={{ height: 44, backgroundColor: c.line, borderRadius: 10 }} />)}</View>
        ) : near.length === 0 ? (
          <Text style={{ padding: 20, color: c.slate }}>{t('home.empty')}</Text>
        ) : (
          <FlatList
            data={near}
            keyExtractor={(r) => r.id}
            renderItem={({ item: r }) => (
              <Pressable onPress={() => router.push(`/report/${r.id}`)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingVertical: 8 }}>
                <View style={{ width: 44, height: 44, borderRadius: 10, backgroundColor: c.sand, alignItems: 'center', justifyContent: 'center' }}>
                  <SeverityShape severity={r.severity} category={r.category} size={18} />
                </View>
                <View style={{ flex: 1, gap: 3 }}>
                  <Text variant="semi" style={{ fontSize: 14 }} numberOfLines={1}>{r.category ? CATEGORY_LABELS[r.category][ar ? 'ar' : 'en'] : r.ref_code}</Text>
                  <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                    <SeverityChip severity={r.severity} category={r.category} />
                    <Text style={{ fontSize: 12, color: c.slate }}>{STATUS_LABELS[r.status][ar ? 'ar' : 'en']}</Text>
                  </View>
                </View>
                <Text style={{ fontSize: 12, color: c.slate }}>{r.km < 1 ? `${Math.round(r.km * 1000)} m` : `${r.km.toFixed(1)} km`}</Text>
              </Pressable>
            )}
          />
        )}
      </View>
    </View>
  );
}
