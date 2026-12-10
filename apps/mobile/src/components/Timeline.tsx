import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { BadgeCheck, CircleSlash, Send, Sparkles, Users } from 'lucide-react-native';
import { theme } from '@broomup/shared';
import type { Report, ReportEvent, ReportStatus } from '@broomup/shared';
import { t } from '../i18n';
import { Text } from './ui';

const c = theme.colors;
const STEPS: Array<{ status: ReportStatus; icon: typeof Send; key: 'timeline.reported' | 'timeline.verified' | 'timeline.assigned' | 'timeline.cleared' }> = [
  { status: 'reported', icon: Send, key: 'timeline.reported' },
  { status: 'verified', icon: BadgeCheck, key: 'timeline.verified' },
  { status: 'assigned', icon: Users, key: 'timeline.assigned' },
  { status: 'cleared', icon: Sparkles, key: 'timeline.cleared' },
];

const clock = (iso: string | null) => (iso ? new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : '');

/** Design A6 "tideline" timeline: wavy lagoon line, completed nodes filled, future nodes outlined. */
export function Timeline({ report, events }: { report: Report; events: ReportEvent[] }) {
  const times: Record<string, string | null> = { reported: report.reported_at, verified: report.verified_at, assigned: report.assigned_at, cleared: report.cleared_at };
  const noteFor = (s: ReportStatus) => events.filter((e) => e.event_type === 'status_change' && e.status === s).pop()?.note ?? null;
  const steps = report.status === 'rejected'
    ? [STEPS[0], { status: 'rejected' as ReportStatus, icon: CircleSlash, key: 'timeline.rejected' as const }]
    : STEPS;
  const doneIdx = report.status === 'rejected' ? 1 : STEPS.findIndex((s) => s.status === report.status);
  const H = 64;
  return (
    <View style={{ position: 'relative' }}>
      <Svg width={40} height={H * steps.length} style={{ position: 'absolute', start: 0 }}>
        {steps.slice(0, -1).map((_, i) => (
          <Path key={i} d={`M20,${i * H + 12} C16,${i * H + 28} 24,${i * H + 44} 20,${(i + 1) * H + 12}`} stroke={i < doneIdx ? c.lagoon : c.line} strokeWidth={3} fill="none" strokeDasharray={i < doneIdx ? undefined : '5 5'} />
        ))}
      </Svg>
      {steps.map((s, i) => {
        const done = i <= doneIdx;
        const latest = i === doneIdx;
        const Icon = s.icon;
        const color = s.status === 'rejected' ? c.slate : c.lagoon;
        const at = s.status === 'rejected' ? report.rejected_at : times[s.status];
        return (
          <View key={s.status} style={{ flexDirection: 'row', height: H, gap: 12 }}>
            <View style={{ width: 40, alignItems: 'center' }}>
              <View style={{ width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: done ? color : c.white, borderWidth: done ? 0 : 1.5, borderColor: c.line, shadowColor: latest ? c.foam : undefined, shadowOpacity: latest ? 0.9 : 0, shadowRadius: latest ? 5 : 0, elevation: latest ? 3 : 0 }}>
                <Icon size={13} color={done ? '#fff' : c.mist} />
              </View>
            </View>
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text variant="semi" style={{ fontSize: 14, color: done ? c.ink : c.slate }}>{t(s.key)}</Text>
                <Text style={{ fontSize: 12, color: c.slate }}>{done ? clock(at) : ''}</Text>
              </View>
              {done && noteFor(s.status) ? <Text style={{ fontSize: 12.5, color: c.slate }} numberOfLines={2}>{noteFor(s.status)}</Text> : null}
            </View>
          </View>
        );
      })}
    </View>
  );
}
