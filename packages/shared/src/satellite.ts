/**
 * "Satellite watch" replay data for the dashboard.
 *
 * ILLUSTRATIVE ONLY. These polygons are HAND-DRAWN approximations of the October 2026 Gem No. 2 slick
 * off Umm Al Quwain, based on press descriptions (ESA SAR image 21 Oct showed oil ~25 km off UAQ;
 * Sentinel-2 on 24 Oct showed it widening toward shore; oil later reached ~30 km of coast from UAQ to
 * Al Marjan Island). They are NOT derived from processed satellite imagery. The UI labels them
 * "possible slick, please verify". Roadmap: replace with Sentinel-1 dark-spot detections.
 */

export interface SlickFrame {
  date: string; // ISO date
  label: string;
  source_note: string;
  geojson: {
    type: 'Feature';
    properties: { name: string; illustrative: true; confidence: 'unverified' };
    geometry: { type: 'Polygon'; coordinates: number[][][] };
  };
}

const poly = (name: string, ring: Array<[number, number]>): SlickFrame['geojson'] => ({
  type: 'Feature',
  properties: { name, illustrative: true, confidence: 'unverified' },
  // GeoJSON is [lng, lat]; ring is given as [lat, lng] for readability and flipped here.
  geometry: { type: 'Polygon', coordinates: [[...ring, ring[0]].map(([lat, lng]) => [lng, lat])] },
});

export const GEM2_SLICK_FRAMES: SlickFrame[] = [
  {
    date: '2026-10-21',
    label: '21 Oct: dark patch offshore',
    source_note: 'Press-reported ESA radar (SAR) image: oil ~25 km off Umm Al Quwain.',
    geojson: poly('Possible slick 21 Oct', [
      [25.79, 55.38], [25.81, 55.42], [25.8, 55.47], [25.77, 55.48], [25.75, 55.44], [25.76, 55.39],
    ]),
  },
  {
    date: '2026-10-24',
    label: '24 Oct: slick widening toward shore',
    source_note: 'Press-reported Sentinel-2 imagery: slick widening toward the coast.',
    geojson: poly('Possible slick 24 Oct', [
      [25.8, 55.36], [25.83, 55.43], [25.81, 55.53], [25.75, 55.6], [25.69, 55.6], [25.68, 55.53], [25.72, 55.45], [25.75, 55.38],
    ]),
  },
  {
    date: '2026-10-28',
    label: '28 Oct: shoreline impact UAQ to Al Marjan',
    source_note: 'Press reports: ~30 km of coastline oiled from Umm Al Quwain to Al Marjan Island.',
    geojson: poly('Possible slick 28 Oct', [
      [25.78, 55.42], [25.8, 55.55], [25.72, 55.72], [25.68, 55.78], [25.64, 55.74], [25.6, 55.62], [25.57, 55.56], [25.62, 55.52], [25.7, 55.46],
    ]),
  },
];

export const SATELLITE_DISCLAIMER =
  'Possible slick, please verify. Illustrative hand-drawn overlay based on press reports of the Oct 2026 Gem No. 2 spill, not processed satellite data.';
