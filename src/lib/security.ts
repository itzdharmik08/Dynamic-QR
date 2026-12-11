/**
 * Centralized client-side security helpers for URL validation,
 * input sanitization, SVG/XSS defense, open-redirect protection,
 * and login attempt throttling.
 */

const MAX_URL_LENGTH = 2048;

/**
 * Strips ASCII control characters (0x00-0x1F and 0x7F).
 */
export function stripUnsafeControlChars(value: string): string {
  if (!value) return '';
  let out = '';
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    if (code >= 0x20 && code !== 0x7f) {
      out += value[i];
    }
  }
  return out;
}

/**
 * Validates that a URL uses http: or https:, has no embedded credentials,
 * contains no control characters, and fits within safe length limits.
 */
export function isSafeHttpUrl(url: string): boolean {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed || trimmed.length > MAX_URL_LENGTH) return false;
  if (stripUnsafeControlChars(trimmed) !== trimmed) return false;

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return false;
    }
    // Block credential phishing URLs like https://trusted.com@attacker.com
    if (parsed.username !== '' || parsed.password !== '') {
      return false;
    }
    if (!parsed.hostname) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Returns a safe href for external links, neutralizing javascript:/data: payloads.
 */
export function getSafeExternalHref(url: string | undefined | null): string {
  if (!url) return '#';
  return isSafeHttpUrl(url) ? url.trim() : '#';
}

/**
 * Validates that a post-login redirect path is strictly an internal relative route
 * (prevents open-redirect attacks like //evil.com or https://evil.com).
 */
export function isSafeInternalPath(path: string | undefined | null): boolean {
  if (!path || typeof path !== 'string') return false;
  const trimmed = path.trim();
  return (
    trimmed.startsWith('/') &&
    !trimmed.startsWith('//') &&
    !trimmed.startsWith('/\\') &&
    stripUnsafeControlChars(trimmed) === trimmed
  );
}

/**
 * Validates a QR shortcode (alphanumeric, hyphen, underscore; 3-24 chars).
 * Rejects SQL/PostgREST wildcards ('%') and special characters.
 */
export function isValidShortCode(code: string): boolean {
  if (!code || typeof code !== 'string') return false;
  return /^[A-Z0-9_-]{3,24}$/i.test(code.trim());
}

/**
 * Validates an internal record ID (UUID or safe alphanumeric identifier).
 */
export function isValidRecordId(id: string): boolean {
  if (!id || typeof id !== 'string') return false;
  return /^[a-zA-Z0-9_-]{4,64}$/.test(id.trim());
}

/**
 * Sanitizes and truncates a requested path for safe display on the 404 page.
 */
export function sanitizeDisplayPath(pathname: string, maxLen = 64): string {
  const cleaned = stripUnsafeControlChars(pathname || '/').trim() || '/';
  if (cleaned.length <= maxLen) return cleaned;
  return `${cleaned.slice(0, maxLen)}…`;
}

/**
 * Detects common automated vulnerability/scanner probe paths.
 */
export function isSuspiciousProbePath(pathname: string): boolean {
  const lower = (pathname || '').toLowerCase();
  const probeSignatures = [
    '/.env',
    '/.git',
    '/wp-admin',
    '/wp-login',
    '/wp-content',
    '/phpmyadmin',
    '/.htaccess',
    '/etc/passwd',
    '/xmlrpc.php',
    '<script',
    'javascript:',
    '../',
    '%2e%2e',
    'union+select',
    'union%20select',
  ];
  return probeSignatures.some((sig) => lower.includes(sig));
}

/**
 * Strictly validates a hex color (#RGB or #RRGGBB) to prevent SVG attribute injection.
 */
export function sanitizeHexColor(color: string | undefined, fallback = '#059669'): string {
  if (!color || typeof color !== 'string') return fallback;
  const trimmed = color.trim();
  return /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(trimmed) ? trimmed : fallback;
}

/**
 * Escapes XML attribute characters for safe SVG template interpolation.
 */
export function escapeXmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/**
 * Checks raw SVG markup for active scripting vectors before allowing it as a logo.
 */
export function isSafeSvgContent(svgMarkup: string): boolean {
  if (!svgMarkup || typeof svgMarkup !== 'string') return false;
  const lower = svgMarkup.toLowerCase();
  const dangerousPatterns = [
    '<script',
    '</script',
    '<foreignobject',
    '<iframe',
    '<object',
    '<embed',
    'javascript:',
    'vbscript:',
    'data:text/html',
  ];
  if (dangerousPatterns.some((p) => lower.includes(p))) {
    return false;
  }
  // Reject inline event handlers like onload=, onclick=, onerror=
  if (/\son[a-z]+\s*=/.test(lower)) {
    return false;
  }
  return true;
}

/**
 * Validates that an image source (data URL) is safe to render inside QR canvas or SVG.
 */
export function isSafeImageDataUrl(src: string | undefined | null): boolean {
  if (!src || typeof src !== 'string') return false;
  const trimmed = src.trim();
  if (/^data:image\/(?:png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(trimmed)) {
    return true;
  }
  if (trimmed.startsWith('data:image/svg+xml;charset=utf-8,')) {
    try {
      const decoded = decodeURIComponent(trimmed.slice('data:image/svg+xml;charset=utf-8,'.length));
      return isSafeSvgContent(decoded);
    } catch {
      return false;
    }
  }
  if (trimmed.startsWith('data:image/svg+xml;base64,')) {
    try {
      const b64 = trimmed.slice('data:image/svg+xml;base64,'.length);
      const decoded = atob(b64);
      return isSafeSvgContent(decoded);
    } catch {
      return false;
    }
  }
  return false;
}

/**
 * In-memory client-side brute-force throttle for authentication forms.
 */
interface RateLimitState {
  failures: number;
  lockedUntil: number;
}

const authLimitState: RateLimitState = {
  failures: 0,
  lockedUntil: 0,
};

const MAX_ATTEMPTS_BEFORE_LOCK = 5;

export function getAuthCooldownSeconds(): number {
  const remainingMs = authLimitState.lockedUntil - Date.now();
  return remainingMs > 0 ? Math.ceil(remainingMs / 1000) : 0;
}

export function recordAuthFailure(): number {
  authLimitState.failures += 1;
  if (authLimitState.failures >= MAX_ATTEMPTS_BEFORE_LOCK) {
    const over = authLimitState.failures - MAX_ATTEMPTS_BEFORE_LOCK;
    const cooldownSec = Math.min(30 * Math.pow(2, over), 120);
    authLimitState.lockedUntil = Date.now() + cooldownSec * 1000;
    return cooldownSec;
  }
  return 0;
}

export function resetAuthFailures(): void {
  authLimitState.failures = 0;
  authLimitState.lockedUntil = 0;
}
