export function Sparkline({ values, color, bars = false }: { values: number[]; color: string; bars?: boolean }) {
  const w = 110, h = 34, max = Math.max(1, ...values);
  if (bars) {
    const bw = w / values.length;
    return (
      <svg width={w} height={h} aria-hidden>
        {values.map((v, i) => (
          <rect key={i} x={i * bw + 2} y={h - (v / max) * (h - 2)} width={bw - 4} height={(v / max) * (h - 2)} fill={color} opacity={i === values.length - 1 ? 0.45 : 1} rx={2} />
        ))}
      </svg>
    );
  }
  const pts = values.map((v, i) => `${(i / Math.max(1, values.length - 1)) * w},${h - 3 - (v / max) * (h - 6)}`).join(' ');
  return (
    <svg width={w} height={h} aria-hidden>
      <polyline points={pts} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}
