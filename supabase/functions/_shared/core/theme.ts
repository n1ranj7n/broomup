// GENERATED from packages/shared/src/theme.ts by scripts/sync-shared-to-functions.mjs. Do not edit.
/**
 * App theme built on the design team's tokens (copied into ./tokens.ts from tatweer/design/tokens.ts).
 * Shape kept stable for both apps: { colors, severity, spacing, radii, fontFamilies, fontSizes } plus extras.
 * To pick up new design tokens: copy the file over ./tokens.ts again. Nothing else should need to change.
 *
 * Data vs design note: the data model stores severity 1-5 (AI output, points, SQL). The design system shows
 * 4 named levels (minor / moderate / serious / hazard) plus "possible" for satellite flags.
 * severityKey() is the single mapping between the two.
 */
import tokens, { colors as tc, severity as ts, status as tst } from './tokens.ts';
import type { Category, ReportStatus } from './types.ts';

export type SeverityLevelKey = 'minor' | 'moderate' | 'serious' | 'hazard';

export const theme = {
  colors: {
    ...tc,
    // semantic aliases used by app code
    primary: tc.lagoon,
    primaryDark: tc.lagoonDeep,
    accent: tc.foam,
    background: tc.salt,
    surface: tc.white,
    text: tc.ink,
    textMuted: tc.slate,
    border: tc.line,
    whatsapp: tc.sourceWhatsApp,
  },
  severity: ts,
  status: tst,
  spacing: tokens.spacing,
  radii: tokens.radii,
  fontFamilies: tokens.fontFamilies,
  fontFamiliesNative: tokens.fontFamiliesNative,
  fontSizes: tokens.fontSizes,
  lineHeights: tokens.lineHeights,
  shadows: tokens.shadows,
  layout: tokens.layout,
} as const;

export type Theme = typeof theme;

/** 1-2 minor, 3 moderate, 4 serious, 5 hazard. Oil sheen at 4+ is always hazard (design rule: oil = hazard). */
export function severityKey(sev: number | null | undefined, category?: Category | null): SeverityLevelKey {
  const s = Math.min(5, Math.max(1, Math.round(sev ?? 1)));
  if (category === 'oil_sheen' && s >= 4) return 'hazard';
  if (s >= 5) return 'hazard';
  if (s === 4) return 'serious';
  if (s === 3) return 'moderate';
  return 'minor';
}

export function severityStyle(sev: number | null | undefined, category?: Category | null) {
  return theme.severity[severityKey(sev, category)];
}

export function severityColor(sev: number | null | undefined, category?: Category | null): string {
  return severityStyle(sev, category).fill;
}

export function statusColor(s: ReportStatus): string {
  return theme.status[s].color;
}

/** Hazard rule from the screen specs: oil/tar or hazard severity shows the "Don't touch it" line. */
export function isHazard(category: Category | null | undefined, sev: number | null | undefined): boolean {
  return category === 'oil_sheen' || category === 'tar_balls' || severityKey(sev, category) === 'hazard';
}
