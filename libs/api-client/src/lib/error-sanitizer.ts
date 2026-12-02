export function getCsrfCookieName(appId?: string | null): string {
  const normalized = (appId ?? 'default').trim().toLowerCase();
  if (!normalized || normalized === 'default' || normalized === 'admin') {
    return 'allgo_csrf_token';
  }
  const safe = normalized.replace(/[^a-z0-9_-]/g, '');
  return safe ? `allgo_csrf_${safe}` : 'allgo_csrf_token';
}

export function sanitizeApiErrorMessage(
  rawMessage: unknown,
  status?: number,
  fallback = 'Something went wrong. Please try again.',
): string {
  const msg = Array.isArray(rawMessage)
    ? rawMessage.filter(Boolean).join('. ')
    : typeof rawMessage === 'string'
      ? rawMessage.trim()
      : '';

  if (!msg) {
    return status && status >= 500
      ? 'Service is temporarily unavailable. Please try again.'
      : fallback;
  }

  if (/^Cannot\s+(GET|POST|PUT|PATCH|DELETE|OPTIONS|HEAD)\s+\//i.test(msg)) {
    return 'This service is temporarily unavailable. Please try again.';
  }

  if (/ECONNREFUSED|ENOTFOUND|ETIMEDOUT|Database service|Internal server error/i.test(msg)) {
    return 'Service is temporarily unavailable. Please try again.';
  }

  return msg;
}
