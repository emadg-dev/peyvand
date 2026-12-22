const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];

export function toPersianDigits(input: number | string): string {
  return String(input).replace(/\d/g, (d) => PERSIAN_DIGITS[Number(d)] ?? d);
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '۰ بایت';
  if (bytes < 1024) return `${toPersianDigits(bytes)} بایت`;
  const kb = bytes / 1024;
  if (kb < 1024) {
    return `${toPersianDigits(kb < 10 ? kb.toFixed(1) : Math.round(kb))} کیلوبایت`;
  }
  const mb = kb / 1024;
  return `${toPersianDigits(mb.toFixed(2))} مگابایت`;
}

export function formatRelativeTimeFa(iso: string, nowMs: number = Date.now()): string {
  const date = new Date(iso);
  const diffSec = Math.floor((nowMs - date.getTime()) / 1000);
  if (Number.isNaN(diffSec)) return '';
  if (diffSec < 10) return 'همین الان';
  if (diffSec < 60) return `${toPersianDigits(diffSec)} ثانیه پیش`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${toPersianDigits(diffMin)} دقیقه پیش`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${toPersianDigits(diffHour)} ساعت پیش`;
  const diffDay = Math.floor(diffHour / 24);
  if (diffDay === 1) return 'دیروز';
  if (diffDay < 7) return `${toPersianDigits(diffDay)} روز پیش`;
  try {
    return new Intl.DateTimeFormat('fa-IR', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  } catch {
    return date.toLocaleDateString('fa-IR');
  }
}

export function formatClockTimeFa(iso: string): string {
  try {
    return new Intl.DateTimeFormat('fa-IR', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }).format(new Date(iso));
  } catch {
    return '';
  }
}

export function detectDeviceLabel(): string {
  if (typeof navigator === 'undefined') return 'web';
  const ua = navigator.userAgent;
  if (/iPhone/i.test(ua)) return 'iPhone';
  if (/iPad/i.test(ua)) return 'iPad';
  if (/Android/i.test(ua)) return 'Android';
  if (/Macintosh|Mac OS X/i.test(ua)) return 'Mac';
  if (/Windows/i.test(ua)) return 'Windows';
  if (/Linux/i.test(ua)) return 'Linux';
  return 'Web';
}

export function sanitizeFileName(name: string): string {
  const cleaned = name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').trim();
  return cleaned.length > 0 ? cleaned.slice(0, 120) : 'peyvand-item';
}

export function buildTextFileName(text: string): string {
  const firstLine = text.trim().split(/\r?\n/)[0] ?? '';
  const slug = sanitizeFileName(firstLine.slice(0, 36)).replace(/\s+/g, ' ');
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  return slug ? `${slug}.txt` : `note-${stamp}.txt`;
}

export function mimeExtension(mime: string): string {
  const map: Record<string, string> = {
    'image/png': 'png',
    'image/jpeg': 'jpg',
    'image/webp': 'webp',
    'image/gif': 'gif',
    'image/svg+xml': 'svg',
    'image/heic': 'heic',
    'image/heif': 'heif',
    'application/pdf': 'pdf',
    'text/plain': 'txt',
    'application/json': 'json',
    'application/zip': 'zip',
  };
  return map[mime.toLowerCase()] ?? 'bin';
}

export function isLikelyTextMime(mime: string, name: string): boolean {
  if (mime.startsWith('text/')) return true;
  if (['application/json', 'application/xml', 'application/javascript'].includes(mime)) return true;
  return /\.(txt|md|json|csv|xml|log|js|ts|tsx|jsx|css|html|yaml|yml)$/i.test(name);
}

export function isSafeHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function detectTextDirection(text: string): 'rtl' | 'ltr' {
  const sample = text.trim().slice(0, 200);
  const firstStrong = sample.match(/[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFFa-zA-Z]/);
  if (!firstStrong) return 'rtl';
  return /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/.test(firstStrong[0])
    ? 'rtl'
    : 'ltr';
}
