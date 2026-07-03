import type { FastifyReply } from 'fastify';

/**
 * Content-Security-Policy for the production-served SPA.
 *
 * Tight by default: scripts only from our own origin (no inline, no eval), so
 * even if user-controlled text ever reached the DOM unescaped it could not run.
 * Notes on the few necessary relaxations:
 *  - style-src 'unsafe-inline': CodeMirror and Tailwind set inline style
 *    attributes/elements; style injection is low-risk and unavoidable here.
 *  - img-src/worker-src blob: + data:: pdf.js renders pages to canvas and runs
 *    its renderer in a worker.
 *  - font-src 'self': the @fontsource fonts are bundled and served same-origin.
 */
export const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "worker-src 'self' blob:",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

export interface SecurityHeaderOptions {
  /** Attach the Content-Security-Policy (only when we serve the HTML ourselves). */
  csp?: boolean;
}

/**
 * Apply hardening headers to a response: block MIME sniffing, framing
 * (clickjacking), referrer leakage, and unused browser features; isolate the
 * origin. The CSP is added only when we serve the bundled client, since it
 * would otherwise break the Vite dev server's inline HMR runtime.
 */
export function applySecurityHeaders(reply: FastifyReply, opts: SecurityHeaderOptions = {}): void {
  reply.header('X-Content-Type-Options', 'nosniff');
  reply.header('X-Frame-Options', 'DENY');
  reply.header('Referrer-Policy', 'no-referrer');
  reply.header(
    'Permissions-Policy',
    'camera=(), microphone=(), geolocation=(), browsing-topics=()',
  );
  reply.header('Cross-Origin-Opener-Policy', 'same-origin');
  reply.header('Cross-Origin-Resource-Policy', 'same-origin');
  if (opts.csp) {
    reply.header('Content-Security-Policy', CONTENT_SECURITY_POLICY);
  }
}
