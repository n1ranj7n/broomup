// GENERATED from packages/shared/src/geo.ts by scripts/sync-shared-to-functions.mjs. Do not edit.
import type { Region } from './types.ts';

const EARTH_RADIUS_KM = 6371;

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(a)));
}

const BASE32 = '0123456789bcdefghjkmnpqrstuvwxyz';

/** Standard geohash encoding. Precision 7 is roughly a 150 m cell. Mirrors public.geohash_encode() in SQL. */
export function geohashEncode(lat: number, lng: number, precision = 7): string {
  let latMin = -90, latMax = 90, lngMin = -180, lngMax = 180;
  let hash = '';
  let bit = 0, ch = 0, even = true;
  while (hash.length < precision) {
    if (even) {
      const mid = (lngMin + lngMax) / 2;
      if (lng >= mid) { ch = (ch << 1) | 1; lngMin = mid; } else { ch = ch << 1; lngMax = mid; }
    } else {
      const mid = (latMin + latMax) / 2;
      if (lat >= mid) { ch = (ch << 1) | 1; latMin = mid; } else { ch = ch << 1; latMax = mid; }
    }
    even = !even;
    if (++bit === 5) { hash += BASE32[ch]; bit = 0; ch = 0; }
  }
  return hash;
}

/**
 * Coarse region lookup by bounding boxes. Good enough for routing a beach report to the
 * right emirate-level body; NOT an official boundary dataset. Mirrors public.region_for() in SQL.
 */
export function regionFor(lat: number, lng: number): Region {
  if (lat >= 25.28 && lat <= 26.2 && lng >= 55.33 && lng <= 56.2) return 'northern_emirates';
  if (lat >= 24.79 && lat <= 25.33 && lng >= 54.89 && lng <= 55.65) return 'dubai';
  if (lat >= 24.2 && lat <= 24.79 && lng >= 54.2 && lng <= 54.95) return 'abu_dhabi_city';
  if (lat >= 22.6 && lat <= 24.8 && lng >= 51.5 && lng < 54.2) return 'al_dhafra';
  return 'other';
}

export function isValidLatLng(lat: unknown, lng: unknown): lat is number {
  return (
    typeof lat === 'number' && typeof lng === 'number' &&
    Number.isFinite(lat) && Number.isFinite(lng) &&
    lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180
  );
}

/** Google Maps turn-by-turn link for crews. No API key needed. */
export function directionsUrl(lat: number, lng: number): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${lat.toFixed(6)},${lng.toFixed(6)}`;
}
