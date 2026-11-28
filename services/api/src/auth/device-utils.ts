export const SESSION_COOKIE_NAME = 'allgo_admin_token';
export const CSRF_COOKIE_NAME = 'allgo_csrf_token';
export const CSRF_HEADER_NAME = 'x-allgo-csrf';

export function normalizeAppId(appId?: string | null): string {
  const normalized = (appId || 'default').trim().toLowerCase();
  if (!normalized || normalized === 'default' || normalized === 'admin') {
    return 'admin';
  }
  return normalized.replace(/[^a-z0-9_-]/g, '') || 'admin';
}

export function getSessionCookieName(appId?: string | null): string {
  const normalized = normalizeAppId(appId);
  if (normalized === 'admin') {
    return SESSION_COOKIE_NAME;
  }
  return `allgo_session_${normalized}`;
}

export function getCsrfCookieName(appId?: string | null): string {
  const normalized = normalizeAppId(appId);
  if (normalized === 'admin') {
    return CSRF_COOKIE_NAME;
  }
  return `allgo_csrf_${normalized}`;
}

export function extractSessionTokenFromRequest(req: {
  cookies?: Record<string, string | undefined>;
  headers?: Record<string, any>;
}): string | null {
  const appHeader = req.headers?.['x-allgo-app'];
  const appId = Array.isArray(appHeader) ? appHeader[0] : appHeader;
  // Strictly isolate sessions per appId when X-AllGo-App is provided — never fall back across apps.
  const targetCookie =
    typeof appId === 'string' && appId.trim() ? getSessionCookieName(appId) : SESSION_COOKIE_NAME;
  return req.cookies?.[targetCookie] || extractCookie(req.headers?.cookie, targetCookie);
}

export function parseDeviceName(userAgent?: string | null, platform?: string | null): string {
  const ua = (userAgent || '').trim();
  if (!ua) {
    if (platform === 'ANDROID') return 'Android Device';
    if (platform === 'IOS') return 'iOS Device';
    return 'Web Browser';
  }

  let browser = '';
  if (/Edg\//i.test(ua)) browser = 'Edge';
  else if (/OPR\/|Opera/i.test(ua)) browser = 'Opera';
  else if (/Chrome\//i.test(ua) && !/Chromium/i.test(ua)) browser = 'Chrome';
  else if (/Firefox\//i.test(ua)) browser = 'Firefox';
  else if (/Safari\//i.test(ua) && !/Chrome\//i.test(ua)) browser = 'Safari';
  else if (/Dart|Flutter|AllGo/i.test(ua)) browser = 'AllGo App';
  else if (/curl/i.test(ua)) browser = 'cURL';
  else if (/Postman/i.test(ua)) browser = 'Postman';

  let os = '';
  if (/iPhone/i.test(ua)) os = 'iPhone';
  else if (/iPad/i.test(ua)) os = 'iPad';
  else if (/Android/i.test(ua)) os = 'Android';
  else if (/Macintosh|Mac OS X/i.test(ua)) os = 'macOS';
  else if (/Windows/i.test(ua)) os = 'Windows';
  else if (/Linux/i.test(ua)) os = 'Linux';

  if (browser && os) return `${browser} on ${os}`;
  if (browser) return browser;
  if (os) return `${os} Device`;
  return ua.slice(0, 80);
}

export function extractCookie(cookieHeader: string | undefined, name: string): string | null {
  if (!cookieHeader) return null;
  const parts = cookieHeader.split(';');
  for (const part of parts) {
    const eqIdx = part.indexOf('=');
    if (eqIdx === -1) continue;
    const key = part.slice(0, eqIdx).trim();
    if (key === name) {
      const raw = part.slice(eqIdx + 1).trim();
      if (!raw) return null;
      try {
        return decodeURIComponent(raw);
      } catch {
        return raw;
      }
    }
  }
  return null;
}
