#!/usr/bin/env node
/**
 * Auditoría en vivo con `impeccable@4.13.14 detect --cdp` sobre el build de producción.
 * Lanza el servidor estático (`tools/serve-dist.mjs`) y un Chromium de Playwright con puerto CDP
 * en la misma ejecución (requisito Windows sandbox/red local), crea un viaje con datos ricos
 * y escanea las rutas principales en móvil (360px) y escritorio (1280px).
 *
 * Uso: node tools/audit-impeccable-live.mjs
 */
import { spawn, spawnSync } from 'node:child_process';
import { chromium } from '@playwright/test';

const PORT = 4431;
const CDP_PORT = 9333;
const BASE_URL = `http://127.0.0.1:${PORT}`;

const VIEWPORTS = [
  { name: 'mobile-360', width: 360, height: 800 },
  { name: 'desktop-1280', width: 1280, height: 800 },
];

async function waitForServer(url, timeoutMs = 15_000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      /* esperando arranque */
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`El servidor no respondió a tiempo en ${url}`);
}

async function seedRichTrip(page) {
  await page.goto(BASE_URL, { waitUntil: 'domcontentloaded' });
  await page.getByPlaceholder('¿Cómo te llamas?').first().fill('Viajera Impeccable');
  await page.getByRole('button', { name: 'Comienza a planificar' }).first().click();
  await page.getByRole('heading', { level: 1, name: 'Mis viajes' }).waitFor({ state: 'attached' });

  await page.goto(`${BASE_URL}/viajes/nuevo`, { waitUntil: 'domcontentloaded' });
  const modal = page.getByRole('dialog').filter({ hasText: 'Cuéntanos lo esencial para comenzar' });
  await modal.getByLabel('Título del viaje').fill('Auditoría Impeccable');
  const next = modal.getByRole('button', { name: 'Siguiente' });
  if (await next.isVisible()) await next.click();
  await modal.getByRole('button', { name: 'Iniciar viaje' }).click();
  await page.waitForURL(/\/viajes\/[0-9a-f-]{36}\/planificador$/);
  const tripBase = new URL(page.url()).pathname.replace(/\/planificador$/, '');

  for (const [query, name] of [
    ['madr', 'Madrid'],
    ['valen', 'Valencia'],
  ]) {
    await page.getByLabel('Buscar ciudad').fill(query);
    await page
      .getByTestId('city-results')
      .getByRole('button', { name: new RegExp(name) })
      .first()
      .click();
    await page
      .getByTestId('planner-status')
      .getByText(new RegExp(`${name} añadida`))
      .waitFor();
  }

  await page.goto(`${BASE_URL}${tripBase}/planificador/integrantes`, {
    waitUntil: 'domcontentloaded',
  });
  await page
    .getByRole('button', { name: 'Añadir', exact: true })
    .or(page.getByRole('button', { name: 'Integrante', exact: true }))
    .filter({ visible: true })
    .first()
    .click();
  const memberDialog = page.getByRole('dialog').filter({ hasText: 'Añadir integrante' });
  await memberDialog.getByLabel('Nombre (obligatorio)').fill('Bruno Auditoría');
  const nextM = memberDialog.getByRole('button', { name: 'Siguiente' });
  if (await nextM.isVisible()) await nextM.click();
  await memberDialog.getByRole('button', { name: 'Guardar integrante' }).click();
  await page.getByTestId('members-status').waitFor();

  await page.goto(`${BASE_URL}${tripBase}/reservas`, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: 'Aprobar y empezar a reservar' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Aprobar igualmente' }).click();
  await page
    .getByTestId('bookings-pill')
    .getByText(/Reservas en curso/)
    .waitFor();

  console.log(`Seed completado (${tripBase})`);
  return tripBase;
}

function runImpeccableCdp() {
  const isWin = process.platform === 'win32';
  const res = spawnSync(
    isWin ? 'cmd.exe' : 'npx',
    isWin
      ? ['/c', 'npx', '--yes', 'impeccable@4.13.14', 'detect', '--cdp', String(CDP_PORT), '--json']
      : ['--yes', 'impeccable@4.13.14', 'detect', '--cdp', String(CDP_PORT), '--json'],
    {
      encoding: 'utf8',
      timeout: 30_000,
    },
  );
  if (res.error) {
    return { error: res.error.message, findings: [], advisory: [] };
  }
  const stdout = (res.stdout ?? '').trim();
  if (!stdout) {
    return { error: res.stderr || `exit ${res.status}`, findings: [], advisory: [] };
  }
  try {
    const parsed = JSON.parse(stdout);
    const items = Array.isArray(parsed) ? parsed : (parsed.results ?? [parsed]);
    const findings = items.flatMap((r) => r.findings ?? []);
    const advisory = items.flatMap((r) => r.advisory ?? []);
    return { error: null, findings, advisory, rawStatus: res.status };
  } catch {
    return { error: `JSON inválido: ${stdout.slice(0, 200)}`, findings: [], advisory: [] };
  }
}

async function main() {
  const server = spawn(process.execPath, ['tools/serve-dist.mjs', String(PORT)], {
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let browser;
  let totalPrimary = 0;

  try {
    await waitForServer(BASE_URL);
    console.log(`Servidor en ${BASE_URL}; lanzando Chromium CDP:${CDP_PORT}...`);
    browser = await chromium.launch({
      headless: true,
      args: [`--remote-debugging-port=${CDP_PORT}`],
    });
    const context = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      serviceWorkers: 'block',
    });
    const page = await context.newPage();
    page.setDefaultTimeout(15_000);
    const tripBase = await seedRichTrip(page);

    const routes = [
      ['/viajes', 'viajes'],
      [`${tripBase}/planificador`, 'rutas'],
      [`${tripBase}/planificador/mapa`, 'mapa'],
      [`${tripBase}/planificador/integrantes`, 'integrantes'],
      [`${tripBase}/planificador/presupuesto`, 'presupuesto'],
      [`${tripBase}/reservas`, 'reservas'],
      [`${tripBase}/agenda`, 'agenda'],
      [`${tripBase}/balance`, 'balance'],
    ];

    const summary = new Map();

    for (const vp of VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      for (const [path, label] of routes) {
        await page.goto(`${BASE_URL}${path}`, { waitUntil: 'domcontentloaded' });
        await page.locator('main').waitFor({ state: 'visible' });
        await page.waitForTimeout(150);
        const scan = runImpeccableCdp();
        if (scan.error) {
          console.error(`[ERROR] ${label} @ ${vp.name}: ${scan.error}`);
          continue;
        }
        const primary = scan.findings.filter((f) => !f.advisory);
        totalPrimary += primary.length;
        for (const f of primary) {
          const rule = f.rule ?? f.id ?? 'unknown';
          const key = `${rule}`;
          const prev = summary.get(key) ?? [];
          prev.push(`${label}@${vp.name}: ${f.message ?? f.detail ?? f.snippet ?? ''}`);
          summary.set(key, prev);
        }
        console.log(
          `[${vp.name}] ${label}: ${primary.length} primario(s), ${scan.advisory.length} advisory`,
        );
      }
    }

    console.log('\n=== Resumen Impeccable Live (2 viewports × 8 rutas) ===');
    if (summary.size === 0) {
      console.log('0 hallazgos primarios detectados.');
    } else {
      for (const [rule, entries] of summary.entries()) {
        console.log(`\n- ${rule} (${entries.length}):`);
        for (const e of entries.slice(0, 8)) {
          console.log(`    ${e}`);
        }
        if (entries.length > 8) {
          console.log(`    ... y ${entries.length - 8} más`);
        }
      }
    }

    if (totalPrimary > 0) {
      process.exitCode = 1;
    }
  } finally {
    if (browser) await browser.close().catch(() => {});
    server.kill();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
