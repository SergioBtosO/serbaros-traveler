import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { Clock } from '@/shared/kernel/application/clock';
import type { StopId, TripId } from '@/shared/kernel/domain/ids';
import { ok } from '@/shared/kernel/domain/result';
import { FixedClock } from '@/shared/kernel/testing/fixed-clock';
import { ImmediateTransactionRunner } from '@/shared/kernel/testing/immediate-transaction-runner';
import { InMemoryFileStorage } from '@/shared/kernel/testing/in-memory-file-storage';
import { SequentialIdGenerator } from '@/shared/kernel/testing/sequential-id-generator';
import {
  RouteApprovalCommands,
  RouteApprovalReader,
} from '@/shared/kernel/application/approval-gate';
import {
  AddAgendaEntry,
  RemoveAgendaEntry,
  UpdateAgendaEntry,
} from '../application/agenda-entry.use-cases';
import { ConsumeLegacyAgendaPayload } from '../application/consume-legacy-agenda.use-case';
import {
  GetExperiencePhoto,
  RemoveExperiencePhoto,
  SetExperiencePhoto,
  UpdateExperience,
} from '../application/experience.use-cases';
import { GetTripAgendaQuery } from '../application/get-trip-agenda.query';
import {
  FakeAgendaRouteReader,
  FakeAgendaTripReader,
  FakeBookingItemsReader,
  FakeImageCompressor,
  FakeLegacyAgendaPayloadReader,
  InMemoryAgendaEntryRepository,
  InMemoryAgendaMigrationLog,
  InMemoryExperienceRepository,
  agendaRoute,
  agendaTrip,
  bookingItem,
} from '../testing/agenda-doubles';
import { AgendaPage } from './agenda.page';

const T = 't1' as TripId;

async function render(approved = true) {
  let isApproved = approved;
  const clock = new FixedClock('2027-06-02T09:00:00.000Z');
  const ids = new SequentialIdGenerator();
  const tx = new ImmediateTransactionRunner();
  const trips = new FakeAgendaTripReader();
  const routes = new FakeAgendaRouteReader();
  const bookings = new FakeBookingItemsReader();
  const entries = new InMemoryAgendaEntryRepository();
  const experiences = new InMemoryExperienceRepository();
  const files = new InMemoryFileStorage();
  trips.trips.set(T, agendaTrip(T, '2027-06-01', '2027-06-03'));
  routes.routes.set(
    T,
    agendaRoute('r1', [
      ['s1', 'Lisboa', 2],
      ['s2', 'Oporto', 2],
    ]),
  );
  bookings.items.set(T, [
    bookingItem('b1', { title: 'Hotel Chiado', routeStopRef: 's1' as StopId }),
  ]);
  TestBed.configureTestingModule({
    imports: [AgendaPage],
    providers: [
      { provide: Clock, useValue: clock },
      {
        provide: GetTripAgendaQuery,
        useValue: new GetTripAgendaQuery(trips, routes, bookings, entries, experiences, clock),
      },
      {
        provide: ConsumeLegacyAgendaPayload,
        useValue: new ConsumeLegacyAgendaPayload(
          new FakeLegacyAgendaPayloadReader(),
          new InMemoryAgendaMigrationLog(),
          routes,
          bookings,
          entries,
          experiences,
          files,
          ids,
          tx,
          clock,
        ),
      },
      { provide: AddAgendaEntry, useValue: new AddAgendaEntry(entries, ids, clock) },
      { provide: UpdateAgendaEntry, useValue: new UpdateAgendaEntry(entries, clock) },
      {
        provide: RemoveAgendaEntry,
        useValue: new RemoveAgendaEntry(entries, experiences, files, tx),
      },
      { provide: UpdateExperience, useValue: new UpdateExperience(experiences, clock) },
      {
        provide: SetExperiencePhoto,
        useValue: new SetExperiencePhoto(
          experiences,
          files,
          new FakeImageCompressor(),
          ids,
          tx,
          clock,
        ),
      },
      {
        provide: RemoveExperiencePhoto,
        useValue: new RemoveExperiencePhoto(experiences, files, tx, clock),
      },
      { provide: GetExperiencePhoto, useValue: new GetExperiencePhoto(files) },
      {
        provide: RouteApprovalReader,
        useValue: {
          isApproved: async () => isApproved,
          gateSnapshot: async () => ({
            routeApproved: true,
            budgetApproved: true,
            membersConfirmed: true,
            routeName: 'Ruta 1',
            stopsCount: 2,
            legsCount: 1,
            estimateLabel: '300 € / pers',
            confirmedCount: 2,
            hasDates: true,
          }),
        } satisfies RouteApprovalReader,
      },
      {
        provide: RouteApprovalCommands,
        useValue: {
          toggleGateCheck: async () => undefined,
          approve: async () => {
            isApproved = true;
            return ok(2);
          },
        } satisfies RouteApprovalCommands,
      },
      {
        provide: ActivatedRoute,
        useValue: {
          paramMap: new BehaviorSubject(convertToParamMap({})),
          pathFromRoot: [{ snapshot: { paramMap: convertToParamMap({ tripId: T }) } }],
        },
      },
    ],
  });
  const fixture = TestBed.createComponent(AgendaPage);
  const el = fixture.nativeElement as HTMLElement;
  const settle = async () => {
    for (let i = 0; i < 6; i++) {
      fixture.detectChanges();
      await new Promise((resolve) => setTimeout(resolve, 0));
      await fixture.whenStable();
    }
  };
  await settle();
  const tab = (name: string) =>
    Array.from(el.querySelectorAll<HTMLButtonElement>('[role="tab"]')).find((b) =>
      b.textContent?.includes(name),
    )!;
  return { el, settle, tab, entries, experiences };
}

describe('AgendaPage (P21–P24)', () => {
  it('abre en hoy, con indicadores en Resumen y el aviso de la fecha de regreso (D-44)', async () => {
    const { el, settle, tab } = await render();
    expect(el.querySelector('[data-testid="agenda-title"]')?.textContent).toContain('Agenda');
    expect(el.querySelector('[data-testid="agenda-day-title"]')?.textContent).toContain('Día 2');
    expect(el.querySelector('[data-testid="agenda-warnings"]')?.textContent).toContain(
      'después de la fecha de regreso',
    );
    expect(el.querySelector('[data-testid="agenda-day-items"]')?.textContent).toContain(
      'Hotel Chiado',
    );
    tab('Resumen').click();
    await settle();
    expect(el.querySelector('[data-testid="agenda-progress"]')?.textContent).toContain('0 %');
    expect(el.querySelector('[data-testid="agenda-summary-card"]')).not.toBeNull();
  });

  it('marcar como hecho actualiza el avance', async () => {
    const { el, settle, tab } = await render();
    const box = el.querySelector<HTMLInputElement>('[data-testid="agenda-item"] input')!;
    box.checked = true;
    box.dispatchEvent(new Event('change'));
    await settle();
    expect(el.querySelector('[data-testid="agenda-status"]')?.textContent).toContain('hecho');
    tab('Resumen').click();
    await settle();
    expect(el.querySelector('[data-testid="agenda-progress"]')?.textContent).toContain('20 %');
  });

  it('las pestañas siguen el patrón tabs: una sola enfocable y flechas para moverse', async () => {
    const { el, settle, tab } = await render();
    expect(tab('Hoy').getAttribute('aria-selected')).toBe('true');
    expect(tab('Semana').tabIndex).toBe(-1);
    tab('Hoy').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    await settle();
    expect(tab('Semana').getAttribute('aria-selected')).toBe('true');
    expect(el.querySelectorAll('[data-testid="agenda-week-day"]')).toHaveLength(7);
  });

  it('Mes: rejilla accesible con franjas por destino y navegación por teclado', async () => {
    const { el, settle, tab } = await render();
    tab('Mes').click();
    await settle();
    expect(el.querySelector('table[role="grid"]')).not.toBeNull();
    expect(el.querySelector('[data-testid="agenda-month-title"]')?.textContent).toContain(
      'Junio de 2027',
    );
    const stripes = Array.from(el.querySelectorAll('[data-testid="agenda-month-stripe"]')).map(
      (s) => s.textContent?.trim(),
    );
    expect(stripes).toEqual(['Lisboa', 'Lisboa', 'Oporto', 'Oporto']);
    const focusable = el.querySelectorAll<HTMLButtonElement>(
      '[data-testid="agenda-month-day"][tabindex="0"]',
    );
    expect(focusable).toHaveLength(1);
    expect(focusable[0]?.dataset['date']).toBe('2027-06-02');
    expect(focusable[0]?.getAttribute('aria-label')).toContain('día 2');
    focusable[0]!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown' }));
    await settle();
    expect(
      el.querySelector<HTMLButtonElement>('[data-testid="agenda-month-day"][tabindex="0"]')
        ?.dataset['date'],
    ).toBe('2027-06-09');
    el.querySelector<HTMLButtonElement>('[data-date="2027-06-09"]')!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'PageDown' }),
    );
    await settle();
    expect(el.querySelector('[data-testid="agenda-month-title"]')?.textContent).toContain(
      'Julio de 2027',
    );
  });

  it('Mes: Inicio y Fin van al lunes y al domingo, y el foco sigue al día', async () => {
    const { el, settle, tab } = await render();
    tab('Mes').click();
    await settle();
    const day = (date: string) => el.querySelector<HTMLButtonElement>(`[data-date="${date}"]`)!;
    day('2027-06-02').dispatchEvent(new KeyboardEvent('keydown', { key: 'End' }));
    await settle();
    expect(day('2027-06-06').tabIndex).toBe(0);
    expect(document.activeElement).toBe(day('2027-06-06'));
    day('2027-06-06').dispatchEvent(new KeyboardEvent('keydown', { key: 'Home' }));
    await settle();
    expect(day('2027-05-31').tabIndex).toBe(0);
    expect(document.activeElement).toBe(day('2027-05-31'));
    expect(el.querySelector('[data-testid="agenda-month-title"]')?.textContent).toContain(
      'Mayo de 2027',
    );
  });

  it('subir una foto no repone la nota que se está editando (M10)', async () => {
    const { el, settle } = await render();
    el.querySelector<HTMLButtonElement>('[aria-label^="Calificar"]')!.click();
    await settle();
    const four = document.querySelector<HTMLInputElement>('[data-testid="experience-rating-4"]')!;
    four.checked = true;
    four.dispatchEvent(new Event('change'));
    const input = document.querySelector<HTMLInputElement>('[data-testid="experience-photo"]')!;
    const file = new File([new Uint8Array([0xff, 0xd8, 0xff])], 'foto.jpg', { type: 'image/jpeg' });
    Object.defineProperty(input, 'files', { value: [file], configurable: true });
    input.dispatchEvent(new Event('change'));
    await settle();
    expect(document.body.textContent).toContain('Foto guardada.');
    expect(
      document.querySelector<HTMLInputElement>('[data-testid="experience-rating-4"]')?.checked,
    ).toBe(true);
  });

  it('cada nota lleva su etiqueta, de «Malo» a «Imperdible» (RN-49)', async () => {
    const { el, settle } = await render();
    el.querySelector<HTMLButtonElement>('[aria-label^="Calificar"]')!.click();
    await settle();
    const labels = [1, 2, 3, 4, 5].map((n) =>
      document
        .querySelector(`[data-testid="experience-rating-${n}"]`)!
        .closest('label')!
        .textContent!.trim(),
    );
    expect(labels).toEqual([
      '1 · Malo',
      '2 · Regular',
      '3 · Bueno',
      '4 · Muy bueno',
      '5 · Imperdible',
    ]);
  });

  it('borrar una entrada pide confirmación (D-21, RN-52)', async () => {
    const { el, settle, entries } = await render();
    el.querySelector<HTMLButtonElement>('[data-testid="agenda-add-entry"]')!.click();
    await settle();
    const title = document.querySelector<HTMLInputElement>('#entry-title')!;
    title.value = 'Tranvía 28';
    title.dispatchEvent(new Event('input'));
    expect(document.querySelector<HTMLInputElement>('#entry-time')?.value).toBe('10:00');
    document.querySelector<HTMLButtonElement>('[data-testid="entry-save"]')!.click();
    await settle();
    expect(entries.rows.size).toBe(1);
    el.querySelector<HTMLButtonElement>('[aria-label="Eliminar Tranvía 28"]')!.click();
    await settle();
    expect(entries.rows.size).toBe(1);
    document.querySelector<HTMLButtonElement>('[data-testid="confirm-dialog-ok"]')!.click();
    await settle();
    expect(entries.rows.size).toBe(0);
  });

  it('muestra Borrador provisional, checklist unificado y abre Aprobación antes de reservar', async () => {
    const { el, settle } = await render(false);
    expect(el.querySelector('[data-testid="agenda-provisional-badge"]')?.textContent).toContain(
      'Borrador provisional',
    );
    expect(el.querySelector('[data-testid="agenda-subtitle"]')?.textContent).toContain(
      'Borrador sobre',
    );
    expect(el.querySelector('[data-testid="agenda-provisional-notice"]')?.textContent).toContain(
      'Pendiente para cerrar el itinerario',
    );

    el.querySelector<HTMLButtonElement>('[data-testid="agenda-approve-route-btn"]')!.click();
    await settle();
    expect(document.querySelector('[data-testid="approval-gate-modal"]')).not.toBeNull();
    document.querySelector<HTMLButtonElement>('[data-testid="gate-modal-approve-btn"]')!.click();
    await settle();

    expect(el.querySelector('[data-testid="agenda-provisional-badge"]')).toBeNull();
    expect(el.querySelector('[data-testid="agenda-provisional-notice"]')?.textContent).toContain(
      'Completado',
    );
    // Completado: se pliega solo a una línea.
    expect(el.querySelector('[data-testid="agenda-approve-route-btn"]')).toBeNull();
    expect(el.querySelector('[data-testid="agenda-checklist-toggle"]')?.textContent?.trim()).toBe(
      'Ver ajustes',
    );
    expect(el.querySelector('[data-testid="agenda-approval-toast"]')?.textContent).toContain(
      'Ruta aprobada · Datos sincronizados en Agenda y Balance',
    );

    el.querySelector<HTMLButtonElement>('[data-testid="agenda-checklist-dismiss"]')!.click();
    await settle();
    expect(el.querySelector('[data-testid="agenda-provisional-notice"]')).toBeNull();
  });
});
