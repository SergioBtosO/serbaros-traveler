#!/usr/bin/env node
/**
 * Servidor estático mínimo del build de producción, con la CSP de ADR-016 y fallback SPA.
 * Solo para E2E (Playwright). Uso: node tools/serve-dist.mjs [puerto]
 * FILES_ORIGIN añade a la CSP el almacén de archivos de la cuenta, como en el despliegue (TV2-027).
 */
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { CSP } from './csp.mjs';

const ROOT = resolve('dist/serbaros-traveler/browser');
const PORT = Number(process.argv[2] ?? process.env.PORT ?? 4300);
const POLICY = process.env.FILES_ORIGIN
  ? CSP.replace("connect-src 'self'", `$& ${process.env.FILES_ORIGIN}`)
  : CSP;
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.woff2': 'font/woff2',
  '.ico': 'image/x-icon',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webmanifest': 'application/manifest+json',
  '.txt': 'text/plain; charset=utf-8',
};

async function resolveFile(urlPath) {
  const clean = normalize(decodeURIComponent(urlPath.split('?')[0])).replace(/^([/\\])+/, '');
  const candidate = join(ROOT, clean);
  if (!candidate.startsWith(ROOT + sep) && candidate !== ROOT) return null;
  try {
    const s = await stat(candidate);
    if (s.isFile()) return candidate;
  } catch {
    /* no existe: fallback SPA */
  }
  return extname(clean) ? null : join(ROOT, 'index.html');
}

createServer(async (req, res) => {
  const file = await resolveFile(req.url ?? '/');
  const headers = {
    'Content-Security-Policy': POLICY,
    'X-Content-Type-Options': 'nosniff',
    // ADR-015: Nominatim identifica la app por el origen en `Referer` (m1, second review de S04).
    'Referrer-Policy': 'strict-origin-when-cross-origin',
  };
  if (!file) {
    res.writeHead(404, headers).end('Not found');
    return;
  }
  const body = await readFile(file);
  const rel = file.slice(ROOT.length).replace(/\\/g, '/');
  const noCache =
    rel === '/index.html' ||
    rel === '/ngsw.json' ||
    rel === '/ngsw-worker.js' ||
    rel === '/manifest.webmanifest' ||
    rel === '/config/features.json' ||
    rel === '/config/environment.json';
  res
    .writeHead(200, {
      ...headers,
      'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream',
      ...(noCache ? { 'Cache-Control': 'no-cache, no-store, must-revalidate' } : {}),
    })
    .end(body);
}).listen(PORT, '127.0.0.1', () =>
  console.log(`serve-dist en http://127.0.0.1:${PORT} (CSP activa)`),
);
