import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import {
  ApproveBookingGate,
  CycleBookingStatus,
  DeleteBookingItem,
  ReopenBookingGate,
  SaveBookingItem,
  SetGateCheck,
  SyncRouteBookings,
  UpdateChecklist,
} from '../application/booking.use-cases';
import { GetBookingsOverviewQuery } from '../application/bookings.queries';
import {
  ANA,
  BEA,
  STOP_A,
  TRIP,
  bookingsHarness,
  samplePlan,
  sampleTrip,
} from '../testing/booking-fixtures';
import { BookingsPage } from './bookings.page';
import { BookingsStore } from './bookings.store';

async function setup() {
  const h = bookingsHarness();
  const parent = { snapshot: { paramMap: convertToParamMap({ tripId: TRIP }) } };
  const self = {
    snapshot: { paramMap: convertToParamMap({}) },
    paramMap: new BehaviorSubject(convertToParamMap({})),
  };
  const w = h.workspace;
  TestBed.configureTestingModule({
    imports: [BookingsPage],
    providers: [
      provideRouter([]),
      {
        provide: GetBookingsOverviewQuery,
        useValue: new GetBookingsOverviewQuery(w, h.routes, h.trips),
      },
      { provide: SetGateCheck, useValue: new SetGateCheck(w) },
      {
        provide: ApproveBookingGate,
        useValue: new ApproveBookingGate(w, h.routes, h.trips, h.ids, h.clock),
      },
      { provide: ReopenBookingGate, useValue: new ReopenBookingGate(w) },
      { provide: UpdateChecklist, useValue: new UpdateChecklist(w, h.ids) },
      {
        provide: SyncRouteBookings,
        useValue: new SyncRouteBookings(w, h.routes, h.trips, h.ids, h.clock),
      },
      { provide: SaveBookingItem, useValue: new SaveBookingItem(w, h.trips, h.ids, h.clock) },
      { provide: CycleBookingStatus, useValue: new CycleBookingStatus(w) },
      { provide: DeleteBookingItem, useValue: new DeleteBookingItem(w) },
      { provide: ActivatedRoute, useValue: { ...self, pathFromRoot: [parent, self] } },
    ],
  });
  const fixture = TestBed.createComponent(BookingsPage);
  const el = fixture.nativeElement as HTMLElement;
  const settle = async () => {
    for (let i = 0; i < 8; i++) {
      fixture.detectChanges();
      await new Promise((resolve) => setTimeout(resolve, 0));
      await fixture.whenStable();
    }
  };
  await settle();
  const button = (text: string, root: ParentNode = document) =>
    Array.from(root.querySelectorAll<HTMLButtonElement>('button')).find((b) =>
      b.textContent?.includes(text),
    )!;
  const click = async (b: HTMLElement) => {
    b.click();
    await settle();
  };
  return { h, el, store: fixture.debugElement.injector.get(BookingsStore), settle, button, click };
}

describe('BookingsPage (P15–P20)', () => {
  afterEach(() =>
    document
      .querySelectorAll('z-dialog-container, .cdk-overlay-container')
      .forEach((n) => n.remove()),
  );

  it('D-42: la puerta se aprueba sin 3/3 tras un diálogo que dice qué falta; RN-39 genera', async () => {
    const { h, el, button, click } = await setup();
    expect(el.querySelector('[data-testid="booking-gate"]')).not.toBeNull();
    expect(el.querySelector('[data-testid="bookings-pill"]')?.textContent).toContain(
      'Pendiente de aprobación',
    );

    await click(button('1. Ruta aprobada'));
    expect(
      el.querySelector('[data-check="routeApproved"] button')?.getAttribute('aria-pressed'),
    ).toBe('true');

    await click(button('Aprobar y empezar a reservar'));
    const dialog = document.querySelector('[role="alertdialog"]');
    expect(dialog?.textContent).toContain('«Presupuesto aprobado» y «Integrantes confirmados»');
    expect(await h.gates.get(TRIP)).toMatchObject({ approved: false });

    await click(document.querySelector<HTMLButtonElement>('[data-testid="confirm-dialog-ok"]')!);
    expect((await h.gates.get(TRIP))?.approved).toBe(true);
    expect(el.querySelector('[data-testid="booking-gate"]')).toBeNull();
    expect(el.querySelector('[data-testid="kpi-progress"]')?.textContent).toContain('0%');
    expect(el.querySelector('[data-testid="kpi-forecast"]')?.textContent).toContain(
      '420,00\u00a0€',
    );
    expect(el.querySelector('[data-testid="checklist-count"]')?.textContent).toContain('0 / 4');
    expect(el.querySelector('[data-tab="lodging"]')?.textContent).toContain('(2)');
  });

  it('pestañas, ciclo de estado y borrar con confirmación (D-21, RN-63)', async () => {
    const { h, el, button, click } = await setup();
    await click(button('Aprobar y empezar a reservar'));
    await click(document.querySelector<HTMLButtonElement>('[data-testid="confirm-dialog-ok"]')!);
    await click(el.querySelector<HTMLButtonElement>('[data-tab="transport"]')!);
    const cards = el.querySelectorAll('[data-testid="booking-item"]');
    expect(cards).toHaveLength(1);
    expect(cards[0]?.textContent).toContain('Tren: Ciudad A → Ciudad B');

    await click(cards[0]!.querySelector<HTMLButtonElement>('[data-testid="booking-status"]')!);
    expect(el.querySelector('[data-testid="booking-status"]')?.textContent).toContain('Reservado');

    await click(button('Eliminar', el.querySelector('[data-testid="booking-item"]')!));
    expect(document.querySelector('[role="alertdialog"]')?.textContent).toContain('¿Eliminar');
    expect(await h.items.listByTrip(TRIP)).toHaveLength(3);
    await click(document.querySelector<HTMLButtonElement>('[data-testid="confirm-dialog-ok"]')!);
    expect(await h.items.listByTrip(TRIP)).toHaveLength(2);
    expect(el.querySelector('[data-testid="bookings-status"]')?.textContent).toContain(
      'Reserva eliminada',
    );
  });

  it('RN-43: el alta manual nace «Reservado» y va a su pestaña', async () => {
    const { h, el, button, click, settle } = await setup();
    await click(button('Aprobar y empezar a reservar'));
    await click(document.querySelector<HTMLButtonElement>('[data-testid="confirm-dialog-ok"]')!);
    await click(button('Nueva reserva'));
    const status = document.querySelector<HTMLSelectElement>('#booking-status-select')!;
    expect(status.value).toBe('reserved');
    const category = document.querySelector<HTMLSelectElement>('#booking-category')!;
    category.value = 'activities';
    category.dispatchEvent(new Event('change'));
    const title = document.querySelector<HTMLInputElement>('#booking-title')!;
    title.value = 'Museo';
    title.dispatchEvent(new Event('input'));
    const cost = document.querySelector<HTMLInputElement>('#booking-cost')!;
    cost.value = '25.5';
    cost.dispatchEvent(new Event('input'));
    await settle();
    await click(button('Guardar reserva'));
    const saved = (await h.items.listByTrip(TRIP)).find((i) => i.title === 'Museo');
    expect(saved).toMatchObject({
      status: 'reserved',
      category: 'activities',
      cost: { amountMinor: 2550, currency: 'EUR' },
    });
    expect(el.querySelector('[data-tab="activities"]')?.getAttribute('aria-selected')).toBe('true');
  });
  it('D-45: editar solo el título de una generada cuya parada ya no está no fija el reparto', async () => {
    const { h, el, button, click, settle } = await setup();
    await click(button('Aprobar y empezar a reservar'));
    await click(document.querySelector<HTMLButtonElement>('[data-testid="confirm-dialog-ok"]')!);
    await click(el.querySelector<HTMLButtonElement>('[data-tab="lodging"]')!);
    const cards = Array.from(el.querySelectorAll('[data-testid="booking-item"]'));
    const cardB = cards.find((c) => c.textContent?.includes('Ciudad B'))!;
    await click(cardB.querySelector<HTMLButtonElement>('[data-testid="booking-status"]')!);

    // La ruta de agenda pierde la parada B: la reservada se conserva y su reparto cae en los guardados.
    h.routes.plan = samplePlan([{}]);
    h.trips.trip = sampleTrip(undefined, [[STOP_A, [ANA, BEA]]]);
    await click(button('Sincronizar ruta'));
    await click(
      el.querySelector<HTMLButtonElement>(
        '[aria-label="Editar Alojamiento en Ciudad B (2 noches)"]',
      )!,
    );
    const title = document.querySelector<HTMLInputElement>('#booking-title')!;
    title.value = 'Hotel B';
    title.dispatchEvent(new Event('input'));
    await settle();
    await click(button('Guardar reserva'));
    const saved = (await h.items.listByTrip(TRIP)).find((i) => i.title === 'Hotel B');
    expect(saved).toMatchObject({
      manuallyEdited: false,
      participants: { mode: 'auto', ids: [ANA, BEA] },
    });
  });

  it('si otra persona cambió la reserva, enseña la suya: un segundo «Guardar» no la pisa', async () => {
    const { h, el, button, click, settle } = await setup();
    await click(button('Aprobar y empezar a reservar'));
    await click(document.querySelector<HTMLButtonElement>('[data-testid="confirm-dialog-ok"]')!);
    await click(el.querySelector<HTMLButtonElement>('[data-tab="lodging"]')!);
    await click(
      el.querySelector<HTMLButtonElement>('[aria-label^="Editar Alojamiento en Ciudad B"]')!,
    );
    const before = (await h.items.listByTrip(TRIP)).find((i) =>
      i.title.startsWith('Alojamiento en Ciudad B'),
    )!;
    await h.items.save({
      ...before,
      cost: { amountMinor: 77_700, currency: 'EUR' },
      meta: { ...before.meta, version: before.meta.version + 1 },
    });
    const type = async (selector: string, value: string) => {
      const field = document.querySelector<HTMLInputElement>(selector)!;
      field.value = value;
      field.dispatchEvent(new Event('input'));
      await settle();
    };
    await type('#booking-notes', 'Desayuno incluido');
    await click(button('Guardar reserva'));
    const alert = document.querySelector('#booking-form')!.parentElement!.textContent;
    expect(alert).toContain('Se han recargado');
    expect(document.querySelector<HTMLInputElement>('#booking-cost')!.value).toBe('777');

    await type('#booking-notes', 'Desayuno incluido');
    await click(button('Guardar reserva'));
    expect((await h.items.listByTrip(TRIP)).find((i) => i.id === before.id)).toMatchObject({
      cost: { amountMinor: 77_700 },
      notes: 'Desayuno incluido',
    });
  });

  it('muestra badge en «Sincronizar ruta» si hay paradas nuevas y al abrir retira obsoletas y actualiza noches', async () => {
    const { h, el, store, button, click, settle } = await setup();
    await click(button('Aprobar y empezar a reservar'));
    await click(document.querySelector<HTMLButtonElement>('[data-testid="confirm-dialog-ok"]')!);
    expect(el.querySelector('[data-testid="sync-missing-badge"]')).toBeNull();

    // Se edita la ruta: STOP_A sube a 7 noches y aparece una parada nueva STOP_C.
    const baseStops = samplePlan().stops;
    const stopC = '00000000-0000-4000-8000-000000000203' as typeof STOP_A;
    h.routes.plan = samplePlan([
      { ...baseStops[0]!, nights: 7, lodgingPerPerson: { amountMinor: 31500, currency: 'EUR' } },
      baseStops[1]!,
      { id: stopC, name: 'Ciudad C', nights: 3 },
    ]);
    h.trips.trip = sampleTrip(undefined, [
      [STOP_A, [ANA, BEA]],
      [baseStops[1]!.id, [ANA, BEA]],
      [stopC, [ANA, BEA]],
    ]);

    // Al volver a abrir Reservas: recalcula STOP_A (título y coste) y marca «2» pendientes de añadir.
    await store.open(TRIP);
    await settle();
    expect((await h.items.listByTrip(TRIP)).map((i) => i.title)).toContain(
      'Alojamiento en Ciudad A (7 noches)',
    );
    expect(el.querySelector('[data-testid="sync-missing-badge"]')?.textContent?.trim()).toBe('2');

    // Al pulsar «Sincronizar ruta»: añade STOP_C y desaparece el badge.
    await click(el.querySelector<HTMLButtonElement>('[data-testid="sync-route-btn"]')!);
    expect(el.querySelector('[data-testid="sync-missing-badge"]')).toBeNull();
    expect((await h.items.listByTrip(TRIP)).map((i) => i.title)).toContain(
      'Alojamiento en Ciudad C (3 noches)',
    );

    // Al eliminar Ciudad C de la ruta y abrir Reservas: retira las partidas pending de STOP_C.
    h.routes.plan = samplePlan([
      { ...baseStops[0]!, nights: 7, lodgingPerPerson: { amountMinor: 31500, currency: 'EUR' } },
      baseStops[1]!,
    ]);
    await store.open(TRIP);
    await settle();
    expect((await h.items.listByTrip(TRIP)).some((i) => i.routeStopRef === stopC)).toBe(false);
    expect(el.querySelector('[data-testid="sync-missing-badge"]')).toBeNull();
  });

  it('Comida y Otros sin ciudad del viaje se ven, editan y eliminan en Resumen y Por destino', async () => {
    const { h, el, button, click, settle } = await setup();
    await click(button('Aprobar y empezar a reservar'));
    await click(document.querySelector<HTMLButtonElement>('[data-testid="confirm-dialog-ok"]')!);

    for (const [cat, title] of [
      ['food', 'Supermercado aeropuerto'],
      ['other', 'Seguro médico'],
    ] as const) {
      await click(button('Nueva reserva'));
      const category = document.querySelector<HTMLSelectElement>('#booking-category')!;
      category.value = cat;
      category.dispatchEvent(new Event('change'));
      const titleInput = document.querySelector<HTMLInputElement>('#booking-title')!;
      titleInput.value = title;
      titleInput.dispatchEvent(new Event('input'));
      const costInput = document.querySelector<HTMLInputElement>('#booking-cost')!;
      costInput.value = '15';
      costInput.dispatchEvent(new Event('input'));
      await settle();
      await click(button('Guardar reserva'));
    }

    const summaryOther = el.querySelector('[data-testid="booking-other-items"]')!;
    expect(summaryOther.textContent).toContain('Supermercado aeropuerto');
    expect(summaryOther.textContent).toContain('Seguro médico');

    // Editar desde Resumen.
    await click(
      summaryOther.querySelector<HTMLButtonElement>(
        '[aria-label="Editar Supermercado aeropuerto"]',
      )!,
    );
    const titleInput = document.querySelector<HTMLInputElement>('#booking-title')!;
    titleInput.value = 'Cena en escala';
    titleInput.dispatchEvent(new Event('input'));
    await settle();
    await click(button('Guardar reserva'));
    expect(el.querySelector('[data-testid="booking-other-items"]')?.textContent).toContain(
      'Cena en escala',
    );

    // En «Por destino» salen visibles en «Sin destino asignado» y se pueden eliminar.
    await click(el.querySelector<HTMLButtonElement>('[data-tab="itinerary"]')!);
    const ungrouped = el.querySelector('[data-testid="destination-ungrouped"]')!;
    expect(ungrouped.textContent).toContain('Cena en escala');
    expect(ungrouped.textContent).toContain('Seguro médico');

    await click(
      ungrouped.querySelector<HTMLButtonElement>('[aria-label="Eliminar Seguro médico"]')!,
    );
    await click(document.querySelector<HTMLButtonElement>('[data-testid="confirm-dialog-ok"]')!);
    expect(el.querySelector('[data-testid="destination-ungrouped"]')?.textContent).not.toContain(
      'Seguro médico',
    );
    expect((await h.items.listByTrip(TRIP)).some((i) => i.title === 'Seguro médico')).toBe(false);
  });
});
