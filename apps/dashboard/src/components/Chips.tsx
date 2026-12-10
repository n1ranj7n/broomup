import { BadgeCheck, Circle, CircleSlash, Diamond, MessageCircle, OctagonAlert, Satellite, Send, Smartphone, Sparkles, Triangle, Users } from 'lucide-react';
import { STATUS_LABELS, severityKey, theme } from '@broomup/shared';
import type { Category, ReportSource, ReportStatus } from '@broomup/shared';

const SHAPES = { minor: Circle, moderate: Triangle, serious: Diamond, hazard: OctagonAlert, possible: Satellite } as const;

/** Design rule: severity = shape icon + label + tint, never colour alone. */
export function SeverityChip({ severity, category, solid = false }: { severity: number | null; category?: Category | null; solid?: boolean }) {
  if (severity == null) return <span className="chip" style={{ background: theme.colors.salt, color: theme.colors.slate }}>Unchecked</span>;
  const key = severityKey(severity, category);
  const s = theme.severity[key];
  const Icon = SHAPES[key];
  return (
    <span className="chip" style={{ background: solid ? s.fill : s.tint, color: solid ? s.onFill : s.text }} title={`Severity ${severity}/5`}>
      <Icon size={12} strokeWidth={2.5} /> {s.label}
    </span>
  );
}

export function PossibleChip() {
  const s = theme.severity.possible;
  return <span className="chip" style={{ background: s.fill, color: s.onFill }}><Satellite size={12} /> {s.label}</span>;
}

export function SourceBadge({ source }: { source: ReportSource }) {
  return source === 'whatsapp' ? (
    <span className="src" style={{ color: theme.colors.sourceWhatsApp }}><MessageCircle size={11} /> WhatsApp</span>
  ) : (
    <span className="src" style={{ color: theme.colors.sourceApp }}><Smartphone size={11} /> App</span>
  );
}

const STATUS_ICONS = { reported: Send, verified: BadgeCheck, assigned: Users, cleared: Sparkles, rejected: CircleSlash } as const;

export function StatusText({ status, extra }: { status: ReportStatus; extra?: string | null }) {
  const Icon = STATUS_ICONS[status];
  return (
    <span className="status-text" style={{ color: theme.status[status].color }}>
      <Icon size={12} /> {extra ?? STATUS_LABELS[status].en}
    </span>
  );
}

export function SeverityShapeSvg({ severity, category, size = 20, ring = false }: { severity: number | null; category?: Category | null; size?: number; ring?: boolean }) {
  const key = severityKey(severity ?? 1, category);
  return severityShapeSvg(key, size, ring);
}

/** Raw SVG markup for Leaflet divIcons (pins by severity shape, white 2.5 stroke). */
export function severityShapeMarkup(key: keyof typeof SHAPES, size = 20, ring = false): string {
  const fill = theme.severity[key].fill;
  const s = size, h = s / 2;
  const shapes: Record<string, string> = {
    minor: `<circle cx="${h}" cy="${h}" r="${h - 2}" />`,
    moderate: `<polygon points="${h},2 ${s - 2},${s - 3} 2,${s - 3}" />`,
    serious: `<polygon points="${h},1.5 ${s - 1.5},${h} ${h},${s - 1.5} 1.5,${h}" />`,
    hazard: `<polygon points="${s * 0.3},1.5 ${s * 0.7},1.5 ${s - 1.5},${s * 0.3} ${s - 1.5},${s * 0.7} ${s * 0.7},${s - 1.5} ${s * 0.3},${s - 1.5} 1.5,${s * 0.7} 1.5,${s * 0.3}" />`,
    possible: `<circle cx="${h}" cy="${h}" r="${h - 2}" />`,
  };
  const ringSvg = ring ? `<circle cx="${h}" cy="${h}" r="${h + 7}" fill="none" stroke="${theme.colors.ink}" stroke-width="2.5" />` : '';
  const pad = ring ? 10 : 0;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${s + pad * 2}" height="${s + pad * 2}" viewBox="${-pad} ${-pad} ${s + pad * 2} ${s + pad * 2}">${ringSvg}<g fill="${fill}" stroke="#fff" stroke-width="2.5" stroke-linejoin="round">${shapes[key]}</g></svg>`;
}

function severityShapeSvg(key: keyof typeof SHAPES, size: number, ring: boolean) {
  return <span style={{ display: 'inline-flex' }} dangerouslySetInnerHTML={{ __html: severityShapeMarkup(key, size, ring) }} />;
}
