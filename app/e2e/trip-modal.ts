import type { Locator, Page } from '@playwright/test';

/** En móvil (< 600px) el modal de viaje tiene 2 pasos; avanza al paso 2 si aparece «Siguiente». */
export async function advanceTripModalOnMobile(modal: Locator): Promise<void> {
  const next = modal.getByRole('button', { name: 'Siguiente', exact: true });
  if (await next.isVisible()) {
    await next.click();
  }
}

/** Rellena inicio y regreso abriendo el selector unificado de rango si está contraído. */
export async function fillTripDates(modal: Locator, start: string, end: string): Promise<void> {
  const startInput = modal.getByLabel('Fecha de inicio');
  if (!(await startInput.isVisible())) {
    await modal.getByTestId('trip-date-range-trigger').click();
  }
  await startInput.fill(start);
  await modal.getByLabel('Fecha de regreso').fill(end);
  const doneBtn = modal.getByTestId('date-range-done');
  if (await doneBtn.isVisible()) {
    await doneBtn.click();
    await modal.getByTestId('date-range-panel').waitFor({ state: 'hidden' });
  }
}

/** Envía el modal de viaje (avanza al paso 2 en móvil si hace falta). */
export async function submitTripModal(
  modal: Locator,
  label: 'Iniciar viaje' | 'Guardar cambios' = 'Iniciar viaje',
): Promise<void> {
  await advanceTripModalOnMobile(modal);
  await modal.getByRole('button', { name: label }).click();
}

/** Envía el modal de integrante (avanza al paso 2 en móvil si hace falta). */
export async function submitMemberModal(modal: Locator): Promise<void> {
  await advanceTripModalOnMobile(modal);
  await modal.getByRole('button', { name: 'Guardar integrante' }).click();
}

/** Abre «Nueva reserva» en escritorio o con el botón contextual «Reserva» en móvil. */
export async function clickNewBooking(page: Page): Promise<void> {
  await page
    .getByRole('button', { name: 'Nueva reserva' })
    .or(page.getByRole('button', { name: 'Reserva', exact: true }))
    .or(page.getByRole('button', { name: 'Añadir alojamiento' }))
    .or(page.getByRole('button', { name: 'Alojamiento', exact: true }))
    .filter({ visible: true })
    .first()
    .click();
}

/** Abre «Añadir» integrante en escritorio o con el botón contextual «Integrante» en móvil. */
export async function clickAddMember(page: Page): Promise<void> {
  await page
    .getByRole('button', { name: 'Añadir', exact: true })
    .or(page.getByRole('button', { name: 'Integrante', exact: true }))
    .filter({ visible: true })
    .first()
    .click();
}

/** Abre «Nuevo grupo» en escritorio o con el botón contextual «Grupo» en móvil. */
export async function clickNewGroup(page: Page): Promise<void> {
  await page
    .getByRole('button', { name: 'Nuevo grupo', exact: true })
    .or(page.getByRole('button', { name: 'Grupo', exact: true }))
    .filter({ visible: true })
    .first()
    .click();
}
