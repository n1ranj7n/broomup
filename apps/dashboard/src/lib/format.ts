/** Design rule: 4 decimals, hemisphere letters: 24.1043° N, 53.4417° E */
export function formatCoords(lat: number, lng: number): string {
  return `${Math.abs(lat).toFixed(4)}° ${lat >= 0 ? 'N' : 'S'}, ${Math.abs(lng).toFixed(4)}° ${lng >= 0 ? 'E' : 'W'}`;
}

/** Relative time for lists: "4 min", "1 h", "Yesterday". */
export function relTime(iso: string, now = Date.now()): string {
  const m = Math.max(0, Math.round((now - Date.parse(iso)) / 60000));
  if (m < 1) return 'now';
  if (m < 60) return `${m} min`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h`;
  if (h < 48) return 'Yesterday';
  return `${Math.round(h / 24)} d`;
}

/** Absolute 24h time in Gulf Standard Time, for timelines. */
export function clock(iso: string | null | undefined): string {
  if (!iso) return '';
  return new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Dubai' });
}

export function dateTime(iso: string | null | undefined): string {
  if (!iso) return '';
  return new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Dubai' });
}

/** "6h 40m" */
export function hoursToLabel(h: number | null): string {
  if (h == null) return '-';
  const hh = Math.floor(h);
  const mm = Math.round((h - hh) * 60);
  return hh ? `${hh}h ${mm}m` : `${mm}m`;
}

/** Masked phone for the dashboard: +971 50 *** 4417 */
export function maskPhone(p: string | null): string {
  if (!p) return '';
  const d = p.replace(/\D/g, '');
  if (d.length < 8) return '***';
  return `+${d.slice(0, 3)} ${d.slice(3, 5)} *** ${d.slice(-4)}`;
}

/** Client-side resize to 1280px long edge, JPEG 0.7, before uploading an after photo. */
export async function compressImage(file: File, maxEdge = 1280, quality = 0.7): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, maxEdge / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  canvas.getContext('2d')!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  return await new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('compress failed'))), 'image/jpeg', quality));
}
