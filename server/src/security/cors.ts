/**
 * CORS origin policy.
 *
 * The browser talks to the app same-origin (via the Vite dev proxy in
 * development, or a co-hosted build in production), so legitimate API calls
 * carry either no `Origin` header or the app's own origin. Cross-origin calls
 * therefore come from *other* websites. We allow loopback and private-LAN
 * origins (so the app works across your home/office network) plus an optional
 * explicit `CLIENT_ORIGIN`, and reject everything else — this keeps a malicious
 * third-party site from making credentialed calls against the API.
 */
export function isAllowedOrigin(origin: string | undefined): boolean {
  // No Origin header: same-origin navigation, curl, or server-to-server. Allow.
  if (!origin) return true;

  let hostname: string;
  try {
    hostname = new URL(origin).hostname;
  } catch {
    return false; // malformed Origin
  }

  if (hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1') return true;
  // Private IPv4 ranges (RFC 1918): 10/8, 192.168/16, 172.16–172.31/12.
  if (/^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(hostname)) return true;
  if (/^192\.168\.\d{1,3}\.\d{1,3}$/.test(hostname)) return true;
  if (/^172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}$/.test(hostname)) return true;

  const explicit = process.env.CLIENT_ORIGIN;
  if (explicit && origin === explicit) return true;

  return false;
}
