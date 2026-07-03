export const SESSION_COOKIE = 'resutex_session';
/** Session lifetime in seconds (30 days). */
export const SESSION_MAX_AGE_S = 60 * 60 * 24 * 30;

/** Pull the session token out of a raw Cookie header. */
export function readSessionCookie(header: string | undefined): string | undefined {
  if (!header) return undefined;
  for (const part of header.split(';')) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    const name = part.slice(0, eq).trim();
    if (name === SESSION_COOKIE) return decodeURIComponent(part.slice(eq + 1).trim());
  }
  return undefined;
}

/**
 * Add `Secure` only when explicitly served over TLS (COOKIE_SECURE=1). Browsers
 * DROP a `Secure` cookie over plain HTTP, which would break login on a LAN/HTTP
 * deployment — so default off, and opt in once you terminate HTTPS (reverse
 * proxy or a real certificate).
 */
function secureAttr(): string {
  return process.env.COOKIE_SECURE === '1' ? '; Secure' : '';
}

/**
 * Serialise the session cookie. HttpOnly (no JS access) + SameSite=Lax (CSRF
 * mitigation) + Secure in production.
 */
export function serializeSessionCookie(token: string): string {
  return `${SESSION_COOKIE}=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${SESSION_MAX_AGE_S}${secureAttr()}`;
}

/** A Set-Cookie value that immediately clears the session cookie. */
export function clearSessionCookie(): string {
  return `${SESSION_COOKIE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${secureAttr()}`;
}
