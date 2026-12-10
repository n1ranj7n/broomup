// GENERATED from packages/shared/src/tokens.ts by scripts/sync-shared-to-functions.mjs. Do not edit.
// COPIED from tatweer/design/tokens.ts on 2026-12-06. Owned by the design team: re-copy, don't edit here.
/**
 * BroomUp design tokens
 * Shared by the Expo (React Native) reporter app and the React web dashboard.
 * Plain values only: numbers are density-independent px (RN) and px (web).
 * Colour rule: the brand lives in cool water colours. Warm hues are reserved
 * for severity, so a glance at any screen shows where the problem is.
 */

export const colors = {
  // Brand: "Gulf at depth" to "foam on the shoreline"
  ink: '#0D2E36', // primary text, nav, dark surfaces (14.4:1 on white)
  ink2: '#1C4550', // raised dark surfaces, tideline stroke on ink
  slate: '#4B6870', // secondary text (5.5:1 on salt)
  mist: '#9FB9BF', // tertiary text on ink only (7:1 on ink); borders on white
  line: '#D5E2E2', // hairlines, dividers, input borders
  salt: '#F2F6F5', // app background (cool salt-flat white, not cream)
  white: '#FFFFFF', // cards, sheets
  lagoon: '#0A7C7A', // primary action fill, links (5:1 with white)
  lagoonDeep: '#075E5D', // pressed state
  foam: '#5CD6C8', // accent on ink: Report button, active tab, logo (8.2:1 with ink)
  foamTint: '#DDF5F1', // selected rows, focus halos on light
  sand: '#E9DFCB', // illustration only (photo placeholders, beach in maps). Never a background.
  sea: '#BFE3E0', // water on maps
  land: '#EDEFEA', // land on maps

  // Feedback (non-severity)
  success: '#1F7A52',
  warning: '#8A5A00',
  danger: '#B42318',
  info: '#0A7C7A',
  offline: '#4B6870',

  // Source badges
  sourceApp: '#0D2E36',
  sourceWhatsApp: '#1F7A52',
  sourceSatellite: '#5B4FC4',
} as const;

/**
 * Severity scale. `fill` is the solid swatch (pins, bars, badges with `onFill`
 * text). `text` is safe on white and on `tint`. `tint` is a soft background.
 * Every fill/onFill and text/tint pair meets WCAG AA (4.5:1) for small text.
 * Severity is never shown by colour alone: always pair with the label and the
 * shape glyph (lucide icon name) below.
 */
export const severity = {
  minor: {
    label: 'Minor',
    labelAr: 'بسيط',
    fill: '#1F7A52',
    onFill: '#FFFFFF',
    text: '#1F7A52',
    tint: '#E3F3EA',
    icon: 'circle',
    examples: 'A few items of litter, cigarette filters',
  },
  moderate: {
    label: 'Moderate',
    labelAr: 'متوسط',
    fill: '#F2B21B',
    onFill: '#0D2E36',
    text: '#8A5A00',
    tint: '#FDF1D3',
    icon: 'triangle',
    examples: 'Bottle cluster, bagged waste left behind, 10+ items',
  },
  serious: {
    label: 'Serious',
    labelAr: 'خطير',
    fill: '#C2410C',
    onFill: '#FFFFFF',
    text: '#A8360A',
    tint: '#FDE8DD',
    icon: 'diamond',
    examples: 'Tar balls, dumped construction waste, ghost nets',
  },
  hazard: {
    label: 'Hazard',
    labelAr: 'تهديد بيئي',
    fill: '#9F1239',
    onFill: '#FFFFFF',
    text: '#9F1239',
    tint: '#FBE4EA',
    icon: 'octagon-alert',
    examples: 'Oil sheen, chemical drums, stranded oiled wildlife',
  },
  possible: {
    label: 'Possible, verify',
    labelAr: 'محتمل، يحتاج تأكيد',
    fill: '#5B4FC4',
    onFill: '#FFFFFF',
    text: '#5B4FC4',
    tint: '#ECEAFB',
    icon: 'satellite',
    examples: 'Satellite dark-spot flags not yet checked on the ground',
  },
} as const;

export type SeverityKey = keyof typeof severity;

/** Report lifecycle, in order. Used by the timeline and dashboard filters. */
export const status = {
  queued: { label: 'Queued offline', labelAr: 'في الانتظار', color: '#4B6870', icon: 'cloud-off' },
  reported: { label: 'Reported', labelAr: 'تم الإبلاغ', color: '#0D2E36', icon: 'send' },
  verified: { label: 'Verified', labelAr: 'تم التحقق', color: '#0A7C7A', icon: 'badge-check' },
  assigned: { label: 'Crew assigned', labelAr: 'تم تعيين فريق', color: '#0A7C7A', icon: 'users' },
  cleared: { label: 'Cleared', labelAr: 'تم التنظيف', color: '#1F7A52', icon: 'sparkles' },
  rejected: { label: 'Not actionable', labelAr: 'غير قابل للتنفيذ', color: '#4B6870', icon: 'circle-slash' },
} as const;

/** 4 pt base grid. */
export const spacing = {
  0: 0,
  1: 4,
  2: 8,
  3: 12,
  4: 16,
  5: 20,
  6: 24,
  8: 32,
  10: 40,
  12: 48,
  16: 64,
} as const;

/**
 * Radii follow hierarchy, not one value for everything:
 * chips and tags are tight, cards are medium, sheets and the phone-level
 * containers are large, and only the Report button and avatars are round.
 */
export const radii = {
  xs: 6, // tags, severity chips, map labels
  sm: 10, // inputs, small buttons, thumbnails
  md: 16, // cards, list groups
  lg: 24, // bottom sheets, modals, wallet card
  xl: 32, // camera shutter tray
  pill: 999, // Report button, avatars, segmented controls
} as const;

/**
 * Archivo (variable width) for display, numbers and the wordmark.
 * Readex Pro for all UI text: it carries Latin and Arabic in one family,
 * so English and Arabic share the same rhythm and weight.
 * React Native: load with expo-font / @expo-google-fonts and use the static
 * names in `fontFamiliesNative`.
 */
export const fontFamilies = {
  display: "'Archivo', 'Readex Pro', system-ui, sans-serif",
  body: "'Readex Pro', system-ui, sans-serif",
  arabic: "'Readex Pro', 'Noto Sans Arabic', system-ui, sans-serif",
  numeric: "'Archivo', 'Readex Pro', system-ui, sans-serif",
} as const;

export const fontFamiliesNative = {
  display: 'Archivo_800ExtraBold',
  displaySemi: 'Archivo_600SemiBold',
  body: 'ReadexPro_400Regular',
  bodyMedium: 'ReadexPro_500Medium',
  bodySemi: 'ReadexPro_600SemiBold',
  arabic: 'ReadexPro_400Regular',
} as const;

/** Minor-third-ish scale anchored on 16. */
export const fontSizes = {
  xs: 12, // timestamps, map attributions
  sm: 14, // secondary text, chips
  md: 16, // body
  lg: 18, // list titles
  xl: 22, // screen titles (mobile)
  '2xl': 28, // section heads, dashboard panel titles
  '3xl': 36, // KPI numbers, points balance
  '4xl': 46, // onboarding headline
} as const;

export const lineHeights = {
  tight: 1.1, // display, numbers
  snug: 1.3, // titles
  body: 1.5, // Latin body
  arabic: 1.7, // Arabic body needs more room for marks
} as const;

export const fontWeights = {
  regular: '400',
  medium: '500',
  semibold: '600',
  bold: '700',
  heavy: '800',
} as const;

/** Archivo width axis values (web: font-stretch; RN: use the static cut). */
export const fontWidths = {
  condensed: 75, // dense dashboard tables
  normal: 100,
  expanded: 125, // wordmark, big numbers, onboarding headline
} as const;

export const shadows = {
  // Tinted with ink, never neutral grey. Use sparingly: floating elements only.
  float: { web: '0 8px 24px rgba(13,46,54,0.16)', rn: { shadowColor: '#0D2E36', shadowOpacity: 0.16, shadowRadius: 12, shadowOffset: { width: 0, height: 8 }, elevation: 8 } },
  sheet: { web: '0 -6px 24px rgba(13,46,54,0.12)', rn: { shadowColor: '#0D2E36', shadowOpacity: 0.12, shadowRadius: 12, shadowOffset: { width: 0, height: -6 }, elevation: 12 } },
} as const;

export const motion = {
  fast: 120,
  base: 200,
  slow: 320,
  easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)',
} as const;

/** Touch and layout constants. */
export const layout = {
  minTouch: 44,
  reportButton: 76, // diameter of the main Report button
  tabBarHeight: 64,
  dashboardSidebar: 232,
  dashboardFeed: 380,
  maxContent: 1440,
} as const;

const tokens = { colors, severity, status, spacing, radii, fontFamilies, fontFamiliesNative, fontSizes, lineHeights, fontWeights, fontWidths, shadows, motion, layout };
export default tokens;
