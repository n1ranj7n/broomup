import { useEffect, useState } from 'react';
import { Pause, Play, Satellite } from 'lucide-react';
import { GEM2_SLICK_FRAMES, theme } from '@broomup/shared';

/** Projects the frame polygon into the mock radar tile. */
function toSvgPath(coords: number[][], box = { minLng: 55.3, maxLng: 55.85, minLat: 25.5, maxLat: 25.88 }, w = 400, h = 280) {
  return coords.map(([lng, lat], i) => `${i ? 'L' : 'M'}${((lng - box.minLng) / (box.maxLng - box.minLng)) * w},${((box.maxLat - lat) / (box.maxLat - box.minLat)) * h}`).join(' ') + 'Z';
}

/**
 * Design B4. Honesty rules: never "detected", never a confidence %, always "possible".
 * DEVIATION from the spec on purpose: the spec's attribution reads "Sentinel-1 replay ... Copernicus data", but our
 * polygons are hand-drawn from press reports, not processed SAR, so we say exactly that.
 */
export function SatellitePanel(props: { frame: number; setFrame: (n: number) => void; onShowOnMap: () => void; onGroundCheck: () => void }) {
  const { frame, setFrame, onShowOnMap, onGroundCheck } = props;
  const [playing, setPlaying] = useState(false);
  const f = GEM2_SLICK_FRAMES[frame];
  const purple = theme.severity.possible.fill;

  useEffect(() => {
    if (!playing) return;
    const t = setInterval(() => {
      setFrame((frame + 1) % GEM2_SLICK_FRAMES.length);
      if (frame + 1 >= GEM2_SLICK_FRAMES.length - 1) setPlaying(false);
    }, 900);
    return () => clearInterval(t);
  }, [playing, frame, setFrame]);

  const pct = (frame / (GEM2_SLICK_FRAMES.length - 1)) * 100;
  return (
    <section className="sat" id="satellite-watch" aria-label="Satellite watch">
      <div className="sat-img">
        <svg viewBox="0 0 400 280" preserveAspectRatio="xMidYMid slice" aria-label="Illustrative radar-style tile">
          <defs>
            <filter id="grain"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="4" /><feColorMatrix values="0 0 0 0 0.55  0 0 0 0 0.58  0 0 0 0 0.6  0 0 0 0.55 0" /></filter>
          </defs>
          <rect width="400" height="280" fill="#3a4043" />
          <rect width="400" height="280" filter="url(#grain)" />
          {/* coastline hint (UAQ / RAK side) */}
          <path d="M260,280 C300,230 330,200 400,170 L400,280 Z" fill="#8c9497" opacity="0.8" />
          <path d={toSvgPath(f.geojson.geometry.coordinates[0])} fill="#101314" opacity="0.85" />
          <path d={toSvgPath(f.geojson.geometry.coordinates[0])} fill="none" stroke={purple} strokeWidth="2.5" strokeDasharray="7 5" />
        </svg>
        <span className="sat-flag"><Satellite size={13} /> Possible slick, please verify</span>
        <span className="sat-attr">Illustrative replay: hand-drawn from press reports of the Oct 2026 Gem No. 2 spill off Umm Al Quwain. Not processed satellite data.</span>
      </div>
      <div className="sat-body">
        <h3><Satellite size={18} color={purple} /> Satellite watch</h3>
        <div className="small muted">
          A long dark patch matches a slick pattern. Radar look-alikes include calm water and algae, so a person must check it.
          Sentinel-1 radar passes about every 6 days, so this is the wide net; citizen reports are the ground truth.
        </div>
        <div className="small"><b>{f.label}.</b> <span className="muted">{f.source_note}</span></div>
        <div className="scrubber">
          <button className="play" onClick={() => { if (frame >= GEM2_SLICK_FRAMES.length - 1) setFrame(0); setPlaying(!playing); }} aria-label={playing ? 'Pause replay' : 'Play replay'}>
            {playing ? <Pause size={14} /> : <Play size={14} />}
          </button>
          <div className="track">
            <div className="line" />
            <div className="fill" style={{ width: `${pct}%` }} />
            {GEM2_SLICK_FRAMES.map((fr, i) => (
              <button key={fr.date} className={`tick ${i <= frame ? 'on' : ''}`} style={{ insetInlineStart: `${(i / (GEM2_SLICK_FRAMES.length - 1)) * 100}%` }} onClick={() => setFrame(i)}>
                <i /> {new Date(fr.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
              </button>
            ))}
          </div>
        </div>
        <div className="actions">
          <button className="btn primary" onClick={onGroundCheck}>Request ground check</button>
          <button className="btn" onClick={onShowOnMap}>Show on map</button>
        </div>
      </div>
    </section>
  );
}
