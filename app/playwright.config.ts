import { defineConfig, devices } from '@playwright/test';

/**
 * E2E smoke de V1 (TV1-014). Corre contra el build de producción servido con la CSP de ADR-016,
 * para comprobar a la vez la app y la política de seguridad. Requiere `npm run build` antes.
 */
// E2E_PORT permite correr dos copias del repo a la vez (worktrees) sin compartir servidor.
const PORT = Number(process.env['E2E_PORT'] ?? 4300);
// E2E_WORKERS fija los workers (p. ej. `2`, como en CI, o `50%`). Sin él, el valor de Playwright.
const WORKERS = process.env['E2E_WORKERS'];

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: !!process.env['CI'],
  // Sin reintentos: un test inestable debe fallar a la vista (segunda opinión S01, m4).
  retries: 0,
  workers: WORKERS ? (/^\d+$/.test(WORKERS) ? Number(WORKERS) : WORKERS) : undefined,
  reporter: process.env['CI'] ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    trace: 'retain-on-failure',
    // Los tests con page.route (p. ej. Nominatim) no deben verse interceptados por el SW;
    // los specs de PWA/offline activan `test.use({ serviceWorkers: 'allow' })`.
    serviceWorkers: 'block',
  },
  projects: [
    { name: 'escritorio', use: { ...devices['Desktop Chrome'] } },
    { name: 'movil', use: { ...devices['Pixel 7'] } },
  ],
  webServer: {
    command: `node tools/serve-dist.mjs ${PORT}`,
    // Almacén simulado de los archivos de la cuenta: así las pruebas pasan por la CSP del despliegue.
    env: { FILES_ORIGIN: 'https://archivos.example' },
    url: `http://127.0.0.1:${PORT}`,
    // Solo se reutiliza un servidor ya levantado si se pide (E2E_REUSE_SERVER=1): así no se prueba
    // por error el build de otro worktree que escuche en el mismo puerto (segunda opinión S05, O6).
    reuseExistingServer: !process.env['CI'] && process.env['E2E_REUSE_SERVER'] === '1',
  },
});
