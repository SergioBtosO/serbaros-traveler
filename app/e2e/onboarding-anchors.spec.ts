import { expect, test } from '@playwright/test';

/**
 * Menú de la portada (P01): cada opción salta a su sección dentro de `/bienvenida`.
 * Antes, `href="#…"` se resolvía contra `<base href="/">` (`/#…`): el navegador pedía la raíz al
 * servidor, recargaba la app y volvía a la portada arriba del todo.
 */
test.describe('Portada · enlaces de sección', () => {
  test.skip(
    ({ isMobile }) => isMobile,
    'El menú de secciones solo se muestra en escritorio (md:flex)',
  );

  for (const [label, heading] of [
    ['Qué incluye', 'Todo lo que tu grupo necesita'],
    ['Paso a paso', 'Paso a paso'],
    ['Para grupos', 'Pensado para grupos que salen de sitios distintos'],
  ] as const) {
    test(`«${label}» desplaza a su sección sin recargar`, async ({ page }) => {
      await page.goto('/bienvenida');
      await expect(page).toHaveURL(/\/bienvenida$/);
      // Marca en la ventana: si hubiera recarga, desaparecería.
      await page.evaluate(() => ((window as unknown as { __noReload: boolean }).__noReload = true));
      const requests: string[] = [];
      page.on('request', (r) => {
        if (r.resourceType() === 'document') requests.push(r.url());
      });

      await page
        .getByRole('navigation', { name: 'Secciones de la portada' })
        .getByRole('link', { name: label })
        .click();

      const title = page.getByRole('heading', { level: 2, name: heading });
      await expect(title).toBeFocused();
      await expect(title).toBeInViewport();
      await expect(page).toHaveURL(/\/bienvenida$/);
      expect(
        await page.evaluate(() => (window as unknown as { __noReload?: boolean }).__noReload),
      ).toBe(true);
      expect(requests).toEqual([]);
    });
  }
});
