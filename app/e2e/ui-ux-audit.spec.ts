import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { clickAddMember, clickNewBooking, submitMemberModal, submitTripModal } from './trip-modal';

/**
 * Auditoría multi-viewport UI/UX (móvil 360px, tablet 768px, escritorio 1280px) en toda la app:
 * - Área táctil efectiva >= 44x44px en móvil y tablet (< 1024px) y >= 24x24px (>= 32x32px en solo-icono) en escritorio
 * - Separación >= 8px entre botones adyacentes (>= 10px junto a acciones destructivas)
 * - touch-action: manipulation en botones y steppers
 * - Nombre accesible y atributo title en botones solo-icono de escritorio
 * - Fuente >= 11px en controles interactivos
 * - Cero desborde horizontal
 * - WCAG 2.2 AA con axe-core (incluye target-size y contraste) en temas claro y oscuro
 */

const VIEWPORTS = [
  { name: 'mobile-360', width: 360, height: 800, touchRequired: true },
  { name: 'tablet-768', width: 768, height: 1024, touchRequired: true },
  { name: 'desktop-1280', width: 1280, height: 800, touchRequired: false },
] as const;

interface ControlFinding {
  kind: 'touch-target' | 'gap' | 'touch-action' | 'font-size' | 'a11y-name' | 'desktop-title';
  detail: string;
}

async function seedFullTrip(
  page: Page,
  theme: 'obsidian' | 'daylight' = 'obsidian',
): Promise<string> {
  await page.addInitScript((t) => {
    localStorage.setItem('serbaros_traveler_theme_v1', t);
  }, theme);

  await page.goto('/');
  await expect(page).toHaveURL(/\/bienvenida$/, { timeout: 10_000 });
  await page.getByPlaceholder('¿Cómo te llamas?').first().fill('Viajera Auditoría');
  await page.getByRole('button', { name: 'Comienza a planificar' }).first().click();
  await expect(page.getByRole('heading', { level: 1, name: 'Mis viajes' })).toBeAttached();

  await page.goto('/viajes/nuevo');
  const modal = page.getByRole('dialog').filter({ hasText: 'Cuéntanos lo esencial para comenzar' });
  await modal.getByLabel('Título del viaje').fill('Auditoría UI UX');
  await submitTripModal(modal, 'Iniciar viaje');
  await expect(page).toHaveURL(/\/viajes\/[0-9a-f-]{36}\/planificador$/);
  const tripBase = page.url().replace(/\/planificador$/, '');

  // Añadir 2 paradas desde la lista local de ciudades (sin red).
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
    await expect(page.getByTestId('planner-status')).toContainText(`${name} añadida`);
  }

  // Añadir un segundo integrante.
  await page.goto(`${tripBase}/planificador/integrantes`);
  await clickAddMember(page);
  const memberDialog = page.getByRole('dialog').filter({ hasText: 'Añadir integrante' });
  await memberDialog.getByLabel('Nombre (obligatorio)').fill('Bruno Auditoría');
  await submitMemberModal(memberDialog);
  await expect(page.getByTestId('members-status')).toContainText('Bruno Auditoría añadido');

  // Aprobar reservas y crear 1 partida manual.
  await page.goto(`${tripBase}/reservas`);
  await page.getByRole('button', { name: '1. Ruta aprobada' }).click();
  await page.getByRole('button', { name: 'Aprobar y empezar a reservar' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Aprobar igualmente' }).click();
  await expect(page.getByTestId('bookings-pill')).toContainText('Reservas en curso');

  await clickNewBooking(page);
  const bookingDialog = page.getByRole('dialog').filter({ hasText: 'Reserva de alojamiento' });
  await bookingDialog.getByLabel('Nombre / Proveedor (obligatorio)').fill('Hotel Auditoría');
  await bookingDialog.getByLabel('Costo real total').fill('120');
  await bookingDialog.getByRole('button', { name: 'Guardar reserva' }).click();
  await expect(page.getByTestId('bookings-status')).toContainText('Reserva añadida');

  // Crear 1 actividad en Agenda.
  await page.goto(`${tripBase}/agenda`);
  await page
    .getByTestId('agenda-add-entry')
    .or(page.getByRole('button', { name: 'Actividad', exact: true }))
    .filter({ visible: true })
    .first()
    .click();
  const entryDialog = page.getByRole('dialog', { name: 'Nueva actividad del día' });
  await entryDialog.getByLabel('Título').fill('Visita Museo');
  await entryDialog.getByRole('button', { name: 'Guardar actividad' }).click();
  await expect(page.getByTestId('agenda-day-items')).toContainText('Visita Museo');

  return tripBase;
}

async function auditControlsOnCurrentPage(
  page: Page,
  touchRequired: boolean,
): Promise<{ overflow: { scrollWidth: number; clientWidth: number }; findings: ControlFinding[] }> {
  return page.evaluate((isTouchViewport) => {
    const findings: ControlFinding[] = [];
    const overflow = {
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    };

    const describe = (el: Element): string => {
      const tag = el.tagName.toLowerCase();
      const id = el.id ? `#${el.id}` : '';
      const tid = el.getAttribute('data-testid')
        ? `[data-testid="${el.getAttribute('data-testid')}"]`
        : '';
      const label = (
        el.getAttribute('aria-label') ||
        (el as HTMLElement).innerText ||
        el.getAttribute('placeholder') ||
        ''
      )
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 36);
      return `${tag}${id}${tid}${label ? ` "${label}"` : ''}`;
    };

    const isActuallyVisible = (el: Element): boolean => {
      if (el.closest('[aria-hidden="true"], [hidden], [inert]')) return false;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0.5 || rect.height <= 0.5) return false;
      const st = getComputedStyle(el);
      if (st.display === 'none' || st.visibility === 'hidden' || st.opacity === '0') return false;
      if (st.clip === 'rect(0px, 0px, 0px, 0px)') return false;
      // Excluir elementos ocultos fuera de contenedor con clip sr-only
      if (el.classList.contains('sr-only')) return false;
      return true;
    };

    const computeEffectiveBox = (el: Element) => {
      let target: Element = el;
      if (el instanceof HTMLInputElement && (el.type === 'checkbox' || el.type === 'radio')) {
        const wrappingLabel = el.closest('label');
        if (wrappingLabel) target = wrappingLabel;
      }
      const rect = target.getBoundingClientRect();
      const after = getComputedStyle(target, '::after');
      let padTop = 0;
      let padRight = 0;
      let padBottom = 0;
      let padLeft = 0;
      if (
        after.content &&
        after.content !== 'none' &&
        after.content !== 'normal' &&
        after.position === 'absolute'
      ) {
        const t = parseFloat(after.top);
        const r = parseFloat(after.right);
        const b = parseFloat(after.bottom);
        const l = parseFloat(after.left);
        if (!Number.isNaN(t) && t < 0) padTop = -t;
        if (!Number.isNaN(r) && r < 0) padRight = -r;
        if (!Number.isNaN(b) && b < 0) padBottom = -b;
        if (!Number.isNaN(l) && l < 0) padLeft = -l;
      }
      return {
        rect,
        width: rect.width + padLeft + padRight,
        height: rect.height + padTop + padBottom,
      };
    };

    const selector =
      'button, a[href], input:not([type="hidden"]), select, textarea, [role="button"], [role="tab"], summary';
    const elements = Array.from(document.querySelectorAll(selector)).filter(isActuallyVisible);

    const rowButtons: {
      el: Element;
      desc: string;
      rect: DOMRect;
      isDestructive: boolean;
      insideNavList: boolean;
    }[] = [];

    for (const el of elements) {
      const desc = describe(el);
      const st = getComputedStyle(el);

      // Exención WCAG 2.5.8: enlaces inline dentro de flujo de texto (<p>)
      if (el.tagName === 'A' && el.closest('p') && st.display === 'inline') {
        continue;
      }

      // 1. Tamaño de área táctil / target
      const box = computeEffectiveBox(el);
      const isButtonLike =
        el.tagName === 'BUTTON' ||
        el.getAttribute('role') === 'button' ||
        el.getAttribute('role') === 'tab';
      const text = ((el as HTMLElement).innerText ?? '').replace(/\s+/g, ' ').trim();
      const isIconOnly = isButtonLike && text.length === 0;

      if (isTouchViewport) {
        if (box.width < 43.5 || box.height < 43.5) {
          findings.push({
            kind: 'touch-target',
            detail: `${desc}: área efectiva ${box.width.toFixed(1)}×${box.height.toFixed(1)}px (visual ${box.rect.width.toFixed(1)}×${box.rect.height.toFixed(1)}px) < 44×44px`,
          });
        }
      } else {
        if (box.width < 24 || box.height < 24) {
          findings.push({
            kind: 'touch-target',
            detail: `${desc}: área ${box.width.toFixed(1)}×${box.height.toFixed(1)}px < 24×24px (WCAG 2.2 AA)`,
          });
        }
        if (isIconOnly && el.hasAttribute('z-button') && (box.width < 31.5 || box.height < 31.5)) {
          findings.push({
            kind: 'touch-target',
            detail: `${desc}: botón solo-icono ${box.width.toFixed(1)}×${box.height.toFixed(1)}px < 32×32px`,
          });
        }
      }

      // 2. touch-action: manipulation en botones
      if (isButtonLike && st.touchAction !== 'manipulation') {
        findings.push({
          kind: 'touch-action',
          detail: `${desc}: touch-action="${st.touchAction}" (esperado "manipulation")`,
        });
      }

      // 3. Nombre accesible y title en solo-icono desktop
      if (isButtonLike) {
        const hasName =
          text.length > 0 ||
          !!el.getAttribute('aria-label')?.trim() ||
          !!el.getAttribute('aria-labelledby')?.trim();
        if (!hasName) {
          findings.push({
            kind: 'a11y-name',
            detail: `${desc}: botón sin texto visible ni aria-label`,
          });
        }
        if (!isTouchViewport && isIconOnly && !el.getAttribute('title')?.trim()) {
          findings.push({
            kind: 'desktop-title',
            detail: `${desc}: botón solo-icono en escritorio sin atributo title`,
          });
        }
      }

      // 4. Tamaño de fuente legible (>= 11px) en controles con texto
      const fontSize = parseFloat(st.fontSize);
      const isField =
        el.tagName === 'INPUT' || el.tagName === 'SELECT' || el.tagName === 'TEXTAREA';
      if ((text.length > 0 || isField) && !Number.isNaN(fontSize) && fontSize < 11) {
        findings.push({
          kind: 'font-size',
          detail: `${desc}: font-size ${fontSize.toFixed(1)}px < 11px`,
        });
      }

      if (isButtonLike) {
        const cls = typeof el.className === 'string' ? el.className : '';
        const isDestructive =
          /^(quitar|eliminar|borrar|dar de baja|descartar|revocar)/i.test(text) ||
          /(Quitar|Eliminar|Borrar|Dar de baja)/i.test(el.getAttribute('aria-label') ?? '') ||
          cls.includes('rose-500') ||
          cls.includes('text-destructive');
        rowButtons.push({
          el,
          desc,
          rect: box.rect,
          isDestructive,
          insideNavList: !!el.closest('[role="tablist"], nav'),
        });
      }
    }

    // 5. Separación mínima entre botones adyacentes en la misma fila
    rowButtons.sort((a, b) => a.rect.top - b.rect.top || a.rect.left - b.rect.left);
    for (let i = 0; i < rowButtons.length; i++) {
      const a = rowButtons[i];
      for (let j = i + 1; j < rowButtons.length; j++) {
        const b = rowButtons[j];
        const vOverlap = Math.min(a.rect.bottom, b.rect.bottom) - Math.max(a.rect.top, b.rect.top);
        const minH = Math.min(a.rect.height, b.rect.height);
        if (vOverlap < minH * 0.5) continue;
        // Ignorar controles dentro de un mismo segmented/tablist si están diseñados pegados o comprobar igualmente
        const gap = b.rect.left - a.rect.right;
        if (gap < -2 || gap > 40) continue;
        if (
          a.insideNavList &&
          b.insideNavList &&
          a.el.closest('[role="tablist"]') === b.el.closest('[role="tablist"]')
        ) {
          continue;
        }
        const requiresDestructiveGap = a.isDestructive || b.isDestructive;
        const minGap = requiresDestructiveGap ? 9.5 : 7.5;
        if (gap < minGap) {
          findings.push({
            kind: 'gap',
            detail: `Separación ${gap.toFixed(1)}px (< ${requiresDestructiveGap ? 10 : 8}px) entre ${a.desc} y ${b.desc}`,
          });
        }
      }
    }

    return { overflow, findings };
  }, touchRequired);
}

test('UI/UX Audit multi-viewport (360px, 768px, 1280px): áreas táctiles, separación, tipografía y desborde', async ({
  page,
}) => {
  test.setTimeout(120_000);
  test.skip(test.info().project.name !== 'escritorio', 'Cubre los 3 viewports explícitamente');

  await page.setViewportSize({ width: 1280, height: 800 });
  const tripBase = await seedFullTrip(page, 'obsidian');

  const routes: [string, string][] = [
    ['/viajes', 'viajes'],
    [`${tripBase}/planificador/resumen`, 'resumen'],
    [`${tripBase}/planificador`, 'rutas'],
    [`${tripBase}/planificador/mapa`, 'mapa'],
    [`${tripBase}/planificador/integrantes`, 'integrantes'],
    [`${tripBase}/planificador/grupos`, 'grupos'],
    [`${tripBase}/planificador/presupuesto`, 'presupuesto'],
    [`${tripBase}/reservas`, 'reservas'],
    [`${tripBase}/agenda`, 'agenda'],
    [`${tripBase}/balance`, 'balance'],
    ['/finanzas', 'finanzas'],
    ['/estadisticas', 'estadisticas'],
    ['/respaldo', 'respaldo'],
    ['/perfil', 'perfil'],
    ['/notificaciones', 'notificaciones'],
  ];

  const allFailures: string[] = [];

  for (const vp of VIEWPORTS) {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    for (const [url, label] of routes) {
      await page.goto(url);
      await expect(page.locator('main')).toBeVisible();
      // Dejar estabilizar layout/animaciones iniciales
      await page.waitForTimeout(120);
      const { overflow, findings } = await auditControlsOnCurrentPage(page, vp.touchRequired);
      if (overflow.scrollWidth > overflow.clientWidth) {
        allFailures.push(
          `[${vp.name} · ${label}] Desborde horizontal: scrollWidth=${overflow.scrollWidth} > clientWidth=${overflow.clientWidth}`,
        );
      }
      for (const f of findings) {
        allFailures.push(`[${vp.name} · ${label} · ${f.kind}] ${f.detail}`);
      }
    }
  }

  if (allFailures.length > 0) {
    console.log(
      `\n=== UX_AUDIT_FAILURES (${allFailures.length}) ===\n${allFailures.join('\n')}\n=== END_UX_AUDIT_FAILURES ===\n`,
    );
  }

  expect(
    allFailures,
    `Incumplimientos UI/UX (${allFailures.length}):\n${allFailures.slice(0, 60).join('\n')}${
      allFailures.length > 60 ? `\n... y ${allFailures.length - 60} más` : ''
    }`,
  ).toEqual([]);
});

for (const theme of ['daylight', 'obsidian'] as const) {
  test(`UI/UX Audit WCAG 2.2 AA (axe-core) en móvil y escritorio (${theme})`, async ({ page }) => {
    test.setTimeout(90_000);
    test.skip(test.info().project.name !== 'escritorio', 'Cubre móvil y escritorio explícitamente');

    await page.setViewportSize({ width: 1280, height: 800 });
    const tripBase = await seedFullTrip(page, theme);

    const routes: [string, string][] = [
      ['/viajes', 'viajes'],
      [`${tripBase}/planificador/resumen`, 'resumen'],
      [`${tripBase}/planificador`, 'rutas'],
      [`${tripBase}/planificador/integrantes`, 'integrantes'],
      [`${tripBase}/planificador/presupuesto`, 'presupuesto'],
      [`${tripBase}/reservas`, 'reservas'],
      [`${tripBase}/agenda`, 'agenda'],
      [`${tripBase}/balance`, 'balance'],
    ];

    const violationsList: string[] = [];
    for (const vp of [
      { name: 'mobile-360', width: 360, height: 800 },
      { name: 'desktop-1280', width: 1280, height: 800 },
    ]) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      for (const [url, label] of routes) {
        await page.goto(url);
        await expect(page.locator('main')).toBeVisible();
        const res = await new AxeBuilder({ page })
          .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
          .analyze();
        const serious = res.violations.filter(
          (v) => v.impact === 'critical' || v.impact === 'serious',
        );
        for (const v of serious) {
          violationsList.push(
            `[${theme} · ${vp.name} · ${label}] ${v.id} (${v.impact}): ${v.nodes
              .slice(0, 2)
              .map((n) => n.target.join(' '))
              .join(' | ')}`,
          );
        }
      }
    }

    if (violationsList.length > 0) {
      console.log(
        `\n=== AXE_WCAG22_${theme.toUpperCase()} (${violationsList.length}) ===\n${violationsList.join('\n')}\n=== END_AXE_WCAG22 ===\n`,
      );
    }

    expect(violationsList, `Violaciones WCAG 2.2 AA:\n${violationsList.join('\n')}`).toEqual([]);
  });
}
