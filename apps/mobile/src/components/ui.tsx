import type { ReactNode } from 'react';
import { ActivityIndicator, Image, Pressable, StyleSheet, Text as RNText, View, type ImageSourcePropType, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import Svg, { Circle, Path, Polygon } from 'react-native-svg';
import { BadgeCheck, CircleSlash, CloudOff, Send, Sparkles, Users } from 'lucide-react-native';
import { STATUS_LABELS, severityKey, theme } from '@broomup/shared';
import type { Category, ReportStatus } from '@broomup/shared';
import { isArabic, t } from '../i18n';
import { useStore } from '../lib/store';

const c = theme.colors;
const F = theme.fontFamiliesNative;

/** Text that switches to Readex Pro for Arabic (Archivo has no Arabic glyphs) and applies 1.7 line height. */
export function Text({ style, variant = 'body', children, numberOfLines }: { style?: StyleProp<TextStyle>; variant?: 'body' | 'medium' | 'semi' | 'display' | 'displaySemi'; children: ReactNode; numberOfLines?: number }) {
  const ar = isArabic();
  const family = ar ? (variant === 'body' ? F.body : F.bodySemi) : F[variant === 'medium' ? 'bodyMedium' : variant === 'semi' ? 'bodySemi' : variant];
  return (
    <RNText numberOfLines={numberOfLines} style={[{ fontFamily: family, color: c.ink, fontSize: 15, textAlign: 'auto', writingDirection: ar ? 'rtl' : 'ltr' }, ar && variant === 'body' ? { lineHeight: 15 * 1.7 } : null, style]}>
      {children}
    </RNText>
  );
}

export function Button({ label, onPress, kind = 'primary', icon, disabled, loading, style }: {
  label: string; onPress: () => void; kind?: 'primary' | 'secondary' | 'ghost' | 'danger'; icon?: ReactNode; disabled?: boolean; loading?: boolean; style?: StyleProp<ViewStyle>;
}) {
  const bg = kind === 'primary' ? c.lagoon : kind === 'danger' ? c.white : c.white;
  const fg = kind === 'primary' ? c.white : kind === 'danger' ? c.danger : c.ink;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [styles.btn, { backgroundColor: pressed && kind === 'primary' ? c.lagoonDeep : bg, borderColor: kind === 'primary' ? c.lagoon : c.line, opacity: disabled ? 0.5 : 1 }, kind === 'ghost' && { borderWidth: 0 }, style]}
    >
      {loading ? <ActivityIndicator color={fg} /> : icon}
      <Text variant="semi" style={{ color: fg, fontSize: 15 }}>{label}</Text>
    </Pressable>
  );
}

/** Severity shape (circle, triangle, diamond, octagon) in the severity fill, white stroke. */
export function SeverityShape({ severity, category, size = 14 }: { severity: number | null; category?: Category | null; size?: number }) {
  const key = severityKey(severity ?? 1, category);
  const fill = theme.severity[key].fill;
  const s = size, h = s / 2;
  return (
    <Svg width={s} height={s}>
      {key === 'minor' && <Circle cx={h} cy={h} r={h - 1.5} fill={fill} stroke="#fff" strokeWidth={1.5} />}
      {key === 'moderate' && <Polygon points={`${h},1 ${s - 1},${s - 1.5} 1,${s - 1.5}`} fill={fill} stroke="#fff" strokeWidth={1.5} />}
      {key === 'serious' && <Polygon points={`${h},1 ${s - 1},${h} ${h},${s - 1} 1,${h}`} fill={fill} stroke="#fff" strokeWidth={1.5} />}
      {key === 'hazard' && <Polygon points={`${s * 0.3},1 ${s * 0.7},1 ${s - 1},${s * 0.3} ${s - 1},${s * 0.7} ${s * 0.7},${s - 1} ${s * 0.3},${s - 1} 1,${s * 0.7} 1,${s * 0.3}`} fill={fill} stroke="#fff" strokeWidth={1.5} />}
    </Svg>
  );
}

/** Design rule: severity chip = shape + label + tint. */
export function SeverityChip({ severity, category }: { severity: number | null; category?: Category | null }) {
  if (severity == null) return null;
  const s = theme.severity[severityKey(severity, category)];
  return (
    <View style={[styles.chip, { backgroundColor: s.tint }]}>
      <SeverityShape severity={severity} category={category} size={12} />
      <Text variant="semi" style={{ color: s.text, fontSize: 12 }}>{isArabic() ? s.labelAr : s.label}</Text>
    </View>
  );
}

const STATUS_ICON = { reported: Send, verified: BadgeCheck, assigned: Users, cleared: Sparkles, rejected: CircleSlash } as const;
export function StatusPill({ status }: { status: ReportStatus }) {
  const Icon = STATUS_ICON[status];
  const color = theme.status[status].color;
  return (
    <View style={[styles.chip, { borderWidth: 1, borderColor: color, backgroundColor: c.white }]}>
      <Icon size={12} color={color} />
      <Text variant="semi" style={{ color, fontSize: 12 }}>{STATUS_LABELS[status][isArabic() ? 'ar' : 'en']}</Text>
    </View>
  );
}

export function ConceptTag() {
  return <View style={styles.concept}><Text style={{ fontSize: 11, color: c.slate }}>{t('concept')}</Text></View>;
}

/** Global offline state (design: slate banner under the status bar). */
export function OfflineBanner() {
  const { online, backOnlineMsg } = useStore();
  if (online && !backOnlineMsg) return null;
  return (
    <View style={[styles.banner, { backgroundColor: online ? c.success : c.offline }]}>
      <CloudOff size={14} color="#fff" />
      <Text style={{ color: '#fff', fontSize: 13 }}>{online ? backOnlineMsg : t('offline.banner')}</Text>
    </View>
  );
}

const DEMO_IMAGES: Record<string, ImageSourcePropType> = {
  cleared: require('../../assets/demo-cleared.png'),
  plastic_bottles: require('../../assets/demo-plastic-bottles.png'),
  oil_sheen: require('../../assets/demo-oil-sheen.png'),
  general_litter: require('../../assets/demo-general-litter.png'),
  tar_balls: require('../../assets/demo-tar-balls.png'),
  fishing_gear: require('../../assets/demo-fishing-gear.png'),
  dumped_waste: require('../../assets/demo-dumped-waste.png'),
};

/** Seeded demo rows point at dashboard SVG paths; map them to bundled PNGs on mobile. */
export function photoSource(url: string | null | undefined, category?: Category | null): ImageSourcePropType | null {
  if (!url) return null;
  if (url === 'demo:cleared' || url.endsWith('/cleared.svg')) return DEMO_IMAGES.cleared;
  if (url.startsWith('/demo-photos/')) return DEMO_IMAGES[category ?? ''] ?? DEMO_IMAGES.general_litter;
  return { uri: url };
}

export function Thumb({ url, category, size = 52, radius = 10 }: { url: string | null; category?: Category | null; size?: number; radius?: number }) {
  const src = photoSource(url, category);
  return src ? <Image source={src} style={{ width: size, height: size, borderRadius: radius, backgroundColor: c.sand }} /> : <View style={{ width: size, height: size, borderRadius: radius, backgroundColor: c.sand }} />;
}

/** Decorative tideline wave used under dark panels. */
export function Tideline({ color = c.salt, height = 28 }: { color?: string; height?: number }) {
  return (
    <Svg width="100%" height={height} viewBox="0 0 400 28" preserveAspectRatio="none">
      <Path d="M0,14 C60,0 120,28 200,14 C280,0 340,26 400,12 L400,28 L0,28 Z" fill={color} />
    </Svg>
  );
}

export const styles = StyleSheet.create({
  btn: { minHeight: 52, borderRadius: 14, borderWidth: 1, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: theme.radii.xs, paddingHorizontal: 7, paddingVertical: 2, alignSelf: 'flex-start' },
  concept: { borderWidth: 1, borderColor: c.mist, borderRadius: 6, paddingHorizontal: 6 },
  banner: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingVertical: 8 },
  card: { backgroundColor: c.white, borderRadius: theme.radii.md, padding: 16 },
  h1: { fontSize: 22 },
});
