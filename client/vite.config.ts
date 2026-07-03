/// <reference types="vitest/config" />
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath, URL } from 'node:url';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  server: {
    port: 5173,
    // Listen on all interfaces so other devices on the LAN can reach the app at
    // http://<this-machine-ip>:5173. The API stays localhost-only — Vite proxies
    // /api to it on the host, so it never needs to be exposed.
    host: true,
    // Force the browser to revalidate dev assets every load so code changes show
    // up on a normal refresh — no more "open an incognito tab to see the latest".
    headers: { 'Cache-Control': 'no-cache' },
    proxy: {
      // Client calls /api/* → Fastify on :5179 (with the /api prefix stripped).
      '/api': {
        target: 'http://127.0.0.1:5179',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api/, ''),
      },
    },
  },
  // Production builds: hashed asset filenames already bust caches; pair them with
  // a no-cache index.html (see the preview headers below + deploy note).
  preview: {
    headers: { 'Cache-Control': 'no-cache' },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    css: true,
  },
});
