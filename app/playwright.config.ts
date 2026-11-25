import { defineConfig, devices } from '@playwright/test';

/**
 * E2E smoke de V1 (TV1-014). Corre contra el build de producción servido con la CSP de ADR-016,
 * para comprobar a la vez la app y la política de seguridad. Requiere `npm run build` antes.
 */
const PORT = 4300;

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: !!process.env['CI'],
  // Sin reintentos: un test inestable debe fallar a la vista (segunda opinión S01, m4).
  retries: 0,
  reporter: process.env['CI'] ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'escritorio', use: { ...devices['Desktop Chrome'] } },
    { name: 'movil', use: { ...devices['Pixel 7'] } },
  ],
  webServer: {
    command: `node tools/serve-dist.mjs ${PORT}`,
    url: `http://127.0.0.1:${PORT}`,
    reuseExistingServer: !process.env['CI'],
  },
});
