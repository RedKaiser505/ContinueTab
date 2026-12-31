import type { PlatformType, TimelineItem } from '../types/cuemark';

export const PLATFORM_LABELS: Record<PlatformType, string> = {
  youtube: 'YouTube',
  vimeo: 'Vimeo',
  twitch: 'Twitch',
  spotify: 'Spotify',
  soundcloud: 'SoundCloud',
  dailymotion: 'Dailymotion',
  web: 'Web Media',
};

export function createId(prefix = 'cm'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function formatTime(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(totalSeconds) ? totalSeconds : 0));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  const mm = String(mins).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${mm}:${ss}`;
  }
  return `${mm}:${ss}`;
}

export function formatDurationCompact(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(totalSeconds) ? totalSeconds : 0));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  if (hrs > 0) {
    return mins > 0 ? `${hrs}h ${mins}m` : `${hrs}h`;
  }
  if (mins > 0) return `${mins}m`;
  return `${safe}s`;
}

/** Parses "1:24:08", "14:32", "85s", or "1h12m5s" into total seconds. Returns null if invalid. */
export function parseTimeInput(raw: string): number | null {
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed) return null;

  // Matches "1h2m3s", "12m30s", "90s"
  if (/^(\d+h)?(\d+m)?(\d+s)$/.test(trimmed) || /^(\d+h)(\d+m)?$/.test(trimmed)) {
    const h = Number(trimmed.match(/(\d+)h/)?.[1] ?? 0);
    const m = Number(trimmed.match(/(\d+)m/)?.[1] ?? 0);
    const s = Number(trimmed.match(/(\d+)s/)?.[1] ?? 0);
    return h * 3600 + m * 60 + s;
  }

  // Matches pure seconds integer
  if (/^\d+$/.test(trimmed)) {
    return Number(trimmed);
  }

  // Matches HH:MM:SS or MM:SS
  const parts = trimmed.split(':');
  if (parts.length === 2 || parts.length === 3) {
    const nums = parts.map((p) => (/^\d+$/.test(p) ? Number(p) : NaN));
    if (nums.some((n) => Number.isNaN(n))) return null;
    if (parts.length === 2) {
      return nums[0] * 60 + nums[1];
    }
    return nums[0] * 3600 + nums[1] * 60 + nums[2];
  }

  return null;
}

export function formatRelativeTime(isoDate: string | null | undefined): string {
  if (!isoDate) return 'Never';
  const diffMs = Date.now() - new Date(isoDate).getTime();
  if (Number.isNaN(diffMs) || diffMs < 0) return 'Just now';
  const secs = Math.floor(diffMs / 1000);
  if (secs < 10) return 'Just now';
  if (secs < 60) return `${secs}s ago`;
  const mins = Math.floor(secs / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(isoDate).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function validateUrl(raw: string): { valid: boolean; normalized: string; error?: string } {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { valid: false, normalized: '', error: 'Enter a media URL.' };
  }
  const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(withProtocol);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return { valid: false, normalized: '', error: 'Only http and https URLs are supported.' };
    }
    if (!parsed.hostname || !parsed.hostname.includes('.')) {
      return { valid: false, normalized: '', error: 'Enter a valid domain name (e.g. youtube.com).' };
    }
    return { valid: true, normalized: parsed.toString() };
  } catch {
    return { valid: false, normalized: '', error: 'That URL looks malformed.' };
  }
}

export function detectPlatform(urlString: string): PlatformType {
  try {
    const host = new URL(urlString).hostname.toLowerCase().replace(/^www\./, '');
    if (host.includes('youtube.com') || host === 'youtu.be' || host.includes('youtube-nocookie.com')) {
      return 'youtube';
    }
    if (host.includes('vimeo.com')) return 'vimeo';
    if (host.includes('twitch.tv')) return 'twitch';
    if (host.includes('spotify.com')) return 'spotify';
    if (host.includes('soundcloud.com')) return 'soundcloud';
    if (host.includes('dailymotion.com') || host === 'dai.ly') return 'dailymotion';
    return 'web';
  } catch {
    return 'web';
  }
}

export function getDomainLabel(urlString: string): string {
  try {
    return new URL(urlString).hostname.replace(/^www\./, '');
  } catch {
    return urlString;
  }
}

/** Strips stale timestamp query/hash params so URLs normalize cleanly across saves. */
export function stripTimestampFromUrl(rawUrl: string): string {
  try {
    const u = new URL(rawUrl);
    u.searchParams.delete('t');
    u.searchParams.delete('time_continue');
    u.searchParams.delete('start');
    if (u.hash && /^#t=/i.test(u.hash)) {
      u.hash = '';
    }
    return u.toString();
  } catch {
    return rawUrl;
  }
}

/** Extracts an embedded timestamp (in seconds) from a pasted URL if present. */
export function extractTimestampFromUrl(rawUrl: string): number | null {
  try {
    const u = new URL(rawUrl);
    const param = u.searchParams.get('t') || u.searchParams.get('start') || u.searchParams.get('time_continue');
    if (param) {
      const parsed = parseTimeInput(param);
      if (parsed !== null) return parsed;
    }
    const hashMatch = u.hash.match(/t=([0-9hms:]+)/i);
    if (hashMatch?.[1]) {
      return parseTimeInput(hashMatch[1]);
    }
    return null;
  } catch {
    return null;
  }
}

export function normalizeUrlKey(rawUrl: string): string {
  const clean = stripTimestampFromUrl(rawUrl);
  try {
    const u = new URL(clean);
    u.hostname = u.hostname.toLowerCase().replace(/^www\./, '');
    const normalized = u.toString().replace(/\/$/, '');
    return normalized;
  } catch {
    return clean.trim().toLowerCase().replace(/\/$/, '');
  }
}

/** Generates a platform-aware URL that jumps directly to `seconds`. */
export function buildResumeUrl(rawUrl: string, seconds: number, platform?: PlatformType): string {
  const clean = stripTimestampFromUrl(rawUrl);
  const safeSeconds = Math.max(0, Math.floor(seconds));
  if (safeSeconds <= 0) return clean;

  const detected = platform ?? detectPlatform(clean);
  try {
    const u = new URL(clean);
    if (detected === 'youtube') {
      u.searchParams.set('t', `${safeSeconds}s`);
      return u.toString();
    }
    if (detected === 'twitch') {
      const hrs = Math.floor(safeSeconds / 3600);
      const mins = Math.floor((safeSeconds % 3600) / 60);
      const secs = safeSeconds % 60;
      u.searchParams.set('t', `${hrs}h${String(mins).padStart(2, '0')}m${String(secs).padStart(2, '0')}s`);
      return u.toString();
    }
    if (detected === 'spotify') {
      u.searchParams.set('t', String(safeSeconds));
      return u.toString();
    }
    if (detected === 'dailymotion') {
      u.searchParams.set('start', String(safeSeconds));
      return u.toString();
    }
    // Vimeo, SoundCloud, and generic HTML5 video sites support Media Fragments (#t=)
    u.hash = `t=${safeSeconds}s`;
    return u.toString();
  } catch {
    return clean;
  }
}

export function getProgressPercent(currentTime: number, duration: number): number {
  if (!duration || duration <= 0) return 0;
  return Math.min(100, Math.max(0, Math.round((currentTime / duration) * 100)));
}

function toBase64Url(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(b64url: string): string {
  const b64 = b64url.replace(/-/g, '+').replace(/_/g, '/');
  const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

/** Encodes a single TimelineItem into a portable CueMark URL hash link (#import=...). */
export function buildShareHashLink(item: TimelineItem): string {
  const compact = {
    t: item.title,
    u: stripTimestampFromUrl(item.url),
    c: Math.floor(item.currentTime),
    d: Math.floor(item.duration),
    g: item.tags,
    n: item.notes.map((note) => ({ s: Math.floor(note.timeSeconds), x: note.text })),
    at: item.updatedAt,
  };
  const encoded = toBase64Url(JSON.stringify(compact));
  const base = `${window.location.origin}${window.location.pathname}`;
  return `${base}#import=${encoded}`;
}

export function parseShareHashPayload(hash: string): TimelineItem | null {
  if (!hash || !hash.includes('import=')) return null;
  try {
    const encoded = hash.split('import=')[1]?.split('&')[0];
    if (!encoded) return null;
    const raw = JSON.parse(fromBase64Url(encoded)) as {
      t?: string;
      u?: string;
      c?: number;
      d?: number;
      g?: string[];
      n?: Array<{ s?: number; x?: string }>;
      at?: string;
    };
    if (!raw.u || typeof raw.u !== 'string') return null;
    const check = validateUrl(raw.u);
    if (!check.valid) return null;
    const cleanUrl = stripTimestampFromUrl(check.normalized);
    const now = new Date().toISOString();
    const duration = Math.max(60, Number(raw.d) || 3600);
    const currentTime = Math.min(duration, Math.max(0, Number(raw.c) || 0));
    return {
      id: createId('imp'),
      title: (raw.t || getDomainLabel(cleanUrl)).slice(0, 180),
      url: cleanUrl,
      platform: detectPlatform(cleanUrl),
      currentTime,
      duration,
      completed: currentTime >= duration * 0.95,
      collectionId: null,
      tags: Array.isArray(raw.g) ? raw.g.filter((x): x is string => typeof x === 'string').slice(0, 12) : [],
      notes: Array.isArray(raw.n)
        ? raw.n
            .filter((n) => typeof n?.x === 'string' && n.x.trim().length > 0)
            .slice(0, 50)
            .map((n) => ({
              id: createId('note'),
              timeSeconds: Math.max(0, Math.min(duration, Number(n.s) || 0)),
              text: String(n.x).slice(0, 280),
              createdAt: now,
            }))
        : [],
      updatedAt: typeof raw.at === 'string' ? raw.at : now,
      createdAt: now,
    };
  } catch {
    return null;
  }
}

export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }
  try {
    const el = document.createElement('textarea');
    el.value = text;
    el.style.position = 'fixed';
    el.style.opacity = '0';
    document.body.appendChild(el);
    el.focus();
    el.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(el);
    return ok;
  } catch {
    return false;
  }
}
