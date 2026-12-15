import type { ReportStatus, Tone } from './types';
import { REPORT_STATUSES } from './types';

export const toneText: Record<Tone, string> = {
  neutral: 'text-ink2 bg-raised border-line',
  mint: 'text-mint bg-mint/10 border-mint/25',
  sage: 'text-sage bg-sage/10 border-sage/25',
  ocean: 'text-ocean bg-ocean/10 border-ocean/25',
  lavender: 'text-lavender bg-lavender/10 border-lavender/25',
  amber: 'text-amber bg-amber/10 border-amber/25',
  coral: 'text-coral bg-coral/10 border-coral/25',
};

export const toneHex: Record<Tone, string> = {
  neutral: '#81938F',
  mint: '#80C9A5',
  sage: '#A6D99A',
  ocean: '#83BDEB',
  lavender: '#B7A8EF',
  amber: '#E9B978',
  coral: '#D99191',
};

export function statusMeta(status: ReportStatus) {
  return REPORT_STATUSES.find((s) => s.value === status) ?? REPORT_STATUSES[0];
}

export function kg(n: number): string {
  if (!Number.isFinite(n)) return '0 kg';
  return `${n.toLocaleString('en-IN', { maximumFractionDigits: 1 })} kg`;
}

export function num(n: number): string {
  return (Number.isFinite(n) ? n : 0).toLocaleString('en-IN');
}

export function dateShort(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function dateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  if (!Number.isFinite(diff)) return '—';
  const mins = Math.round(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs} hr ago`;
  const days = Math.round(hrs / 24);
  if (days < 30) return `${days} day${days === 1 ? '' : 's'} ago`;
  return dateShort(iso);
}

export function monthKey(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function monthLabel(key: string): string {
  const [y, m] = key.split('-').map(Number);
  return new Date(y, (m || 1) - 1, 1).toLocaleDateString('en-GB', { month: 'short', year: '2-digit' });
}

export function lastMonths(count: number): string[] {
  const out: string[] = [];
  const now = new Date();
  for (let i = count - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    out.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
  }
  return out;
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');
}

export function isEmail(v: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim());
}

/** Shrink a picture in the browser before upload. Keeps storage small and uploads fast. */
export async function compressImage(file: File, maxSize = 1200, quality = 0.78): Promise<File> {
  if (!file.type.startsWith('image/')) throw new Error('Please choose an image file.');
  if (file.size > 12 * 1024 * 1024) throw new Error('Picture is larger than 12 MB.');
  const bitmap = await new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('This picture could not be read.'));
    img.src = URL.createObjectURL(file);
  });
  const scale = Math.min(1, maxSize / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) return file;
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', quality));
  URL.revokeObjectURL(bitmap.src);
  if (!blob) return file;
  return new File([blob], `${file.name.replace(/\.[^.]+$/, '')}.jpg`, { type: 'image/jpeg' });
}

export function downloadCsv(filename: string, rows: (string | number)[][]) {
  const body = rows
    .map((r) => r.map((c) => `"${String(c ?? '').replace(/"/g, '""')}"`).join(','))
    .join('\r\n');
  const blob = new Blob([`\uFEFF${body}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
