import 'dotenv/config';
import { buildApp } from './app';
import { db } from './db/client';

// Production mode: serve the built client from this server (set by `npm start`).
const serveClient = process.env.SERVE_CLIENT === '1';
const PORT = Number(process.env.PORT ?? 5179);
// When serving the client we ARE the public app → bind all interfaces so other
// devices can reach it. In dev the API stays loopback (Vite proxies to it).
const HOST = process.env.HOST ?? (serveClient ? '0.0.0.0' : '127.0.0.1');

const app = buildApp({ db, serveClient });

app
  .listen({ port: PORT, host: HOST })
  .then((address) => {
    console.log(`[resutex] server listening at ${address}`);
  })
  .catch((err: unknown) => {
    console.error('[resutex] failed to start server', err);
    process.exit(1);
  });
