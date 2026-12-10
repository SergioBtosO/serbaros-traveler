import { expect, type Page } from '@playwright/test';

/**
 * Espera a que el Service Worker termine de guardar todos los chunks de `lazy-chunks` (prefetch).
 *
 * En localhost el SW de Angular hace esa precarga antes de responder a las peticiones (en un dominio
 * real la deja para cuando el navegador está ocioso), así que, sin esta espera, cualquier paso del
 * test puede quedarse esperando unos segundos. Llamar con red, al principio de los specs con SW.
 */
export async function waitForSwPrecache(page: Page): Promise<number> {
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  const expected = await page.evaluate(async () => {
    const manifest = (await fetch('/ngsw.json', { cache: 'no-store' }).then((r) => r.json())) as {
      assetGroups: { name: string; urls: string[] }[];
    };
    return manifest.assetGroups.find((group) => group.name === 'lazy-chunks')?.urls.length ?? 0;
  });
  expect(expected).toBeGreaterThan(0);
  await expect
    .poll(
      () =>
        page.evaluate(async () => {
          const names = (await caches.keys()).filter((name) => name.includes(':lazy-chunks:cache'));
          let count = 0;
          for (const name of names) count += (await (await caches.open(name)).keys()).length;
          return count;
        }),
      { timeout: 30_000 },
    )
    .toBe(expected);
  return expected;
}
