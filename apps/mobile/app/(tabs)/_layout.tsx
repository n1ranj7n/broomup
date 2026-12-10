import { Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Tabs, type BottomTabBarProps } from 'expo-router/js-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';
import { Gift, House, ListChecks, UserRound } from 'lucide-react-native';
import { theme } from '@broomup/shared';
import { t } from '../../src/i18n';
import { Text } from '../../src/components/ui';

const c = theme.colors;
const ICONS = { index: House, reports: ListChecks, points: Gift, profile: UserRound } as const;
const LABELS = { index: 'tabs.home', reports: 'tabs.reports', points: 'tabs.points', profile: 'tabs.profile' } as const;
const DISC = 60;
const ICON_ROW = 26; // icon height + gap; labels of all five columns share the same baseline below it

/** Sweep mark (three strokes + dot), simplified from design/logo.svg. */
function SweepMark({ size = 30, color = c.foam }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 34 34">
      <Path d="M5 24 C11 19 18 18 27 19" stroke={color} strokeWidth={3} strokeLinecap="round" fill="none" />
      <Path d="M7 18 C12 14 18 13 25 13.5" stroke={color} strokeWidth={3} strokeLinecap="round" fill="none" opacity={0.8} />
      <Path d="M10 12.5 C14 9.5 18 9 22 9.2" stroke={color} strokeWidth={3} strokeLinecap="round" fill="none" opacity={0.6} />
      <Circle cx={27} cy={7} r={2.6} fill={color} />
    </Svg>
  );
}

/**
 * Custom tab bar (founder fix): columns flex 1,1,72px,1,1 with 6px side padding, labels on one line,
 * centre Report disc 60px raised above the bar with its label on the same baseline as the others.
 */
function TabBar({ state, navigateToTab }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const label = (txt: string, color: string) => (
    <Text variant="medium" numberOfLines={1} style={{ fontSize: 11, color, textAlign: 'center' }}>{txt}</Text>
  );
  const tab = (name: keyof typeof ICONS) => {
    const index = state.routes.findIndex((r) => r.name === name);
    const focused = state.index === index;
    const color = focused ? c.lagoon : c.slate;
    const Icon = ICONS[name];
    return (
      <Pressable
        key={name}
        accessibilityRole="tab"
        accessibilityState={{ selected: focused }}
        onPress={() => navigateToTab(state.routes[index].key)}
        style={{ flex: 1, alignItems: 'center', paddingTop: 8, minWidth: 0 }}
      >
        <View style={{ height: ICON_ROW, justifyContent: 'flex-start' }}><Icon size={22} color={color} /></View>
        {label(t(LABELS[name]), color)}
      </Pressable>
    );
  };
  return (
    <View style={{ flexDirection: 'row', backgroundColor: '#fff', borderTopWidth: 1, borderTopColor: c.line, paddingHorizontal: 6, paddingBottom: Math.max(insets.bottom, 8) }}>
      {tab('index')}
      {tab('reports')}
      <Pressable accessibilityRole="button" accessibilityLabel={t('tabs.report')} onPress={() => router.push('/camera')} style={{ width: 72, alignItems: 'center', paddingTop: 8 }}>
        {/* disc floats above the bar; this spacer keeps the label on the shared baseline */}
        <View style={{ height: ICON_ROW, width: 72, alignItems: 'center' }}>
          <View style={{ position: 'absolute', bottom: 2, width: DISC, height: DISC, borderRadius: DISC / 2, backgroundColor: c.ink, borderWidth: 4, borderColor: '#fff', alignItems: 'center', justifyContent: 'center', ...theme.shadows.float.rn }}>
            <SweepMark />
          </View>
        </View>
        {label(t('tabs.report'), c.ink)}
      </Pressable>
      {tab('points')}
      {tab('profile')}
    </View>
  );
}

export default function TabsLayout() {
  return (
    <Tabs tabBar={(props) => <TabBar {...props} />} screenOptions={{ headerShown: false }}>
      <Tabs.Screen name="index" />
      <Tabs.Screen name="reports" />
      <Tabs.Screen name="report" />
      <Tabs.Screen name="points" />
      <Tabs.Screen name="profile" />
    </Tabs>
  );
}
