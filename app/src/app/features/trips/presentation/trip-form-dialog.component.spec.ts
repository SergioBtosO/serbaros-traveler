import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { Clock } from '@/shared/kernel/application/clock';
import type { FileId, TripId } from '@/shared/kernel/domain/ids';
import { AccountTrips, NoAccountTrips } from '@/shared/kernel/application/account-trips';
import { TripAccesses } from '@/shared/kernel/application/trip-accesses';
import { ImageCompressor } from '@/shared/kernel/application/image-compressor';
import { FixedClock } from '@/shared/kernel/testing/fixed-clock';
import { ImmediateTransactionRunner } from '@/shared/kernel/testing/immediate-transaction-runner';
import { InMemoryFileStorage } from '@/shared/kernel/testing/in-memory-file-storage';
import { SequentialIdGenerator } from '@/shared/kernel/testing/sequential-id-generator';
import { CreateTrip } from '../application/create-trip.use-case';
import { GetTripQuery } from '../application/get-trip.query';
import { GetTripCoverQuery, SetTripCover } from '../application/set-trip-cover.use-case';
import { UpdateTripDefinition } from '../application/update-trip-definition.use-case';
import type { Trip } from '../domain/trip';
import { InMemoryTripRepository } from '../testing/in-memory-trip-repository';
import { FixedCurrentTravelerReader } from '../testing/trip-doubles';
import { TripFormDialogComponent } from './trip-form-dialog.component';

class FakeCompressor extends ImageCompressor {
  async compress(image: Blob): Promise<Blob> {
    return new Blob([image, '-compressed'], { type: 'image/jpeg' });
  }
}

class InAccount extends NoAccountTrips {
  override signedIn = () => true;
  override has = () => true;
}

class SignedIn extends NoAccountTrips {
  override signedIn = () => true;
}

async function newTrip(id: TripId): Promise<Trip> {
  const trips = new InMemoryTripRepository();
  const create = new CreateTrip(
    trips,
    new FixedCurrentTravelerReader(),
    { next: () => id },
    new FixedClock('2026-12-01T10:00:00.000Z'),
  );
  const created = await create.execute({
    title: 'Lisboa',
    startDate: null,
    endDate: null,
    membersMin: 1,
    membersMax: 4,
    baseCurrency: 'EUR',
  });
  if (!created.ok) throw new Error(created.error.code);
  return created.value;
}

async function setup(
  tripId?: TripId,
  accounts = new NoAccountTrips(),
  prepare: (at: {
    trips: InMemoryTripRepository;
    getTripCover: GetTripCoverQuery;
  }) => unknown = () => undefined,
) {
  const trips = new InMemoryTripRepository();
  const files = new InMemoryFileStorage();
  const clock = new FixedClock('2026-12-01T10:00:00.000Z');
  const ids = new SequentialIdGenerator();
  const tx = new ImmediateTransactionRunner();
  const traveler = new FixedCurrentTravelerReader();
  const compressor = new FakeCompressor();
  const accesses = new TripAccesses();
  if (tripId) accesses.note(tripId, 'owner');

  const createTrip = new CreateTrip(trips, traveler, ids, clock);
  const updateDefinition = new UpdateTripDefinition(trips, clock);
  const getTrip = new GetTripQuery(trips);
  const setTripCover = new SetTripCover(trips, files, compressor, ids, clock, tx);
  const getTripCover = new GetTripCoverQuery(files, trips);
  await prepare({ trips, getTripCover });

  TestBed.configureTestingModule({
    imports: [TripFormDialogComponent],
    providers: [
      provideRouter([]),
      { provide: AccountTrips, useValue: accounts },
      { provide: TripAccesses, useValue: accesses },
      { provide: Clock, useValue: clock },
      { provide: CreateTrip, useValue: createTrip },
      { provide: UpdateTripDefinition, useValue: updateDefinition },
      { provide: GetTripQuery, useValue: getTrip },
      { provide: SetTripCover, useValue: setTripCover },
      { provide: GetTripCoverQuery, useValue: getTripCover },
    ],
  });

  const fixture = TestBed.createComponent(TripFormDialogComponent);
  if (tripId) {
    fixture.componentRef.setInput('tripId', tripId);
  }
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();

  return { fixture, trips, files, createTrip, setTripCover };
}

describe('TripFormDialogComponent (M02)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    document.body.querySelectorAll('.cdk-overlay-container').forEach((el) => {
      el.replaceChildren();
    });
  });

  it('preselecciona la primera portada WebP por defecto al abrir para crear', async () => {
    await setup();
    const playaBtn = document.body.querySelector(
      'button[aria-label="Usar portada Playa"]',
    ) as HTMLButtonElement | null;
    const previewImg = document.body.querySelector(
      '[data-testid="trip-cover-preview"] img',
    ) as HTMLImageElement | null;

    expect(playaBtn?.getAttribute('aria-checked')).toBe('true');
    expect(previewImg?.getAttribute('src')).toBe('/assets/covers/playa.webp');
    expect(
      document.body.querySelectorAll('[aria-label="Portadas por defecto"] button'),
    ).toHaveLength(14);
  });

  it('con la sesión abierta se elige dónde guardar; por defecto, en la cuenta', async () => {
    const { fixture, createTrip } = await setup(undefined, new SignedIn());
    const execute = vi.spyOn(createTrip, 'execute');
    const cover = () => document.body.querySelector('[data-testid="trip-cover"]');
    expect(cover()).not.toBeNull();
    const title = document.body.querySelector('#trip-title') as HTMLInputElement;
    title.value = 'Lisboa';
    title.dispatchEvent(new Event('input'));
    const submit = async () => {
      document.body
        .querySelector('#trip-form')!
        .dispatchEvent(new Event('submit', { cancelable: true }));
      await fixture.whenStable();
      fixture.detectChanges();
    };
    await submit();
    expect(execute).toHaveBeenLastCalledWith(expect.anything(), 'account');
    const device = document.body.querySelector('input[value="device"]') as HTMLInputElement;
    device.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(cover()).not.toBeNull();
    await submit();
    expect(execute).toHaveBeenLastCalledWith(expect.anything(), 'device');
  });

  describe('portada de un viaje de la cuenta (TV2-027)', () => {
    const T = 't1' as TripId;
    const open = async (withCover: boolean, read: () => Promise<Blob | null>) => {
      const context = await setup(T, new InAccount(), async ({ trips, getTripCover }) => {
        const cover = { fileId: 'f' as FileId, mimeType: 'image/jpeg' as const, sizeBytes: 3 };
        const trip = await newTrip(T);
        await trips.save(withCover ? { ...trip, definition: { ...trip.definition, cover } } : trip);
        vi.spyOn(getTripCover, 'execute').mockImplementation(read);
      });
      await new Promise((resolve) => setTimeout(resolve));
      context.fixture.detectChanges();
      const setCover = vi.spyOn(context.setTripCover, 'execute');
      const submit = async () => {
        document.body
          .querySelector('#trip-form')!
          .dispatchEvent(new Event('submit', { cancelable: true }));
        await context.fixture.whenStable();
        context.fixture.detectChanges();
      };
      const kept = () =>
        document.body.querySelector('[data-testid="trip-cover-kept"]')?.textContent ?? '';
      return { ...context, setCover, submit, kept };
    };

    it('si no se puede abrir, lo dice y guardar no la sustituye por la predeterminada', async () => {
      const { submit, setCover, kept, trips } = await open(true, async () => null);
      expect(kept()).toContain('se queda la que hay');
      await submit();
      expect(setCover).not.toHaveBeenCalled();
      expect((await trips.get(T))?.definition.cover?.fileId).toBe('f');
    });

    it('guardar antes de que termine de abrirse tampoco la sustituye', async () => {
      const { submit, setCover } = await open(true, () => new Promise(() => undefined));
      await submit();
      expect(setCover).not.toHaveBeenCalled();
    });

    it('un viaje sin portada se puede guardar sin ponerle ninguna', async () => {
      const { submit, setCover, kept } = await open(false, async () => null);
      expect(kept()).toContain('no tiene portada');
      await submit();
      expect(setCover).not.toHaveBeenCalled();
      expect(document.body.querySelector('#trip-cover-error')).toBeNull();
    });
  });

  it('sin cuenta no se pregunta dónde guardar', async () => {
    await setup();
    expect(document.body.querySelector('[data-testid="trip-place"]')).toBeNull();
  });

  it('bloquea el envío si falta el título y permite guardar sin meta cambiando la moneda', async () => {
    const { fixture, trips } = await setup();
    const form = document.body.querySelector('#trip-form') as HTMLFormElement;
    form.dispatchEvent(new Event('submit', { cancelable: true }));
    fixture.detectChanges();

    expect(document.body.querySelector('#trip-title-error')?.textContent).toContain(
      'Escribe un título para el viaje.',
    );
    expect(document.body.querySelector('#trip-budget-error')).toBeNull();
    expect(await trips.list()).toHaveLength(0);

    const titleInput = document.body.querySelector('#trip-title') as HTMLInputElement;
    titleInput.value = 'Escapada sin meta';
    titleInput.dispatchEvent(new Event('input'));
    (fixture.componentInstance as unknown as { setBaseCurrency(v: string): void }).setBaseCurrency(
      'USD',
    );
    fixture.detectChanges();

    form.dispatchEvent(new Event('submit', { cancelable: true }));
    await fixture.whenStable();
    const list = await trips.list();
    expect(list).toHaveLength(1);
    expect(list[0]!.definition.baseCurrency).toBe('USD');
    expect(list[0]!.definition.budgetGoal).toBeNull();
  });

  it('valida que el wizard móvil no avance al paso 2 si el paso 1 es inválido', async () => {
    const { fixture } = await setup();
    const nextBtn = Array.from(document.body.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Siguiente'),
    )!;
    nextBtn.click();
    fixture.detectChanges();

    expect(document.body.textContent).toContain('Paso 1 de 2');
    expect(document.body.querySelector('#trip-title-error')).not.toBeNull();

    const titleInput = document.body.querySelector('#trip-title') as HTMLInputElement;
    titleInput.value = 'Japón 2027';
    titleInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    nextBtn.click();
    fixture.detectChanges();
    expect(document.body.textContent).toContain('Paso 2 de 2');
  });

  it('permite cambiar entre portadas por defecto y restaurarlas al quitar una foto subida', async () => {
    const { fixture } = await setup();
    const montanaBtn = document.body.querySelector(
      'button[aria-label="Usar portada Montaña"]',
    ) as HTMLButtonElement;
    montanaBtn.click();
    fixture.detectChanges();

    expect(montanaBtn.getAttribute('aria-checked')).toBe('true');
    const previewImg = document.body.querySelector(
      '[data-testid="trip-cover-preview"] img',
    ) as HTMLImageElement;
    expect(previewImg.getAttribute('src')).toBe('/assets/covers/montana.webp');

    // Simular subida de foto propia
    const fileInput = document.body.querySelector('#trip-cover-file') as HTMLInputElement;
    const customFile = new File(['custom'], 'custom.png', { type: 'image/png' });
    Object.defineProperty(fileInput, 'files', { value: [customFile], configurable: true });
    fileInput.dispatchEvent(new Event('change'));
    await new Promise((r) => setTimeout(r, 20));
    fixture.detectChanges();

    expect(montanaBtn.getAttribute('aria-checked')).toBe('false');
    const removeBtn = document.body.querySelector(
      '[data-testid="trip-cover-remove"]',
    ) as HTMLButtonElement;
    expect(removeBtn).not.toBeNull();

    // Quitar foto propia restaura la portada por defecto activa (Montaña)
    removeBtn.click();
    fixture.detectChanges();
    expect(montanaBtn.getAttribute('aria-checked')).toBe('true');
    expect(document.body.querySelector('[data-testid="trip-cover-remove"]')).toBeNull();
  });

  it('crea el viaje y guarda la portada por defecto comprimida al enviar datos válidos', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(new Blob(['webp-bytes'], { type: 'image/webp' }), { status: 200 }),
    );

    const { fixture, trips, files } = await setup();

    const titleInput = document.body.querySelector('#trip-title') as HTMLInputElement;
    titleInput.value = 'Japón 2027';
    titleInput.dispatchEvent(new Event('input'));

    const budgetInput = document.body.querySelector('#trip-budget-amount') as HTMLInputElement;
    budgetInput.value = '1500';
    budgetInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    const form = document.body.querySelector('#trip-form') as HTMLFormElement;
    form.dispatchEvent(new Event('submit', { cancelable: true }));
    await new Promise((r) => setTimeout(r, 40));
    fixture.detectChanges();

    const savedTrips = await trips.list();
    expect(savedTrips).toHaveLength(1);
    expect(savedTrips[0]!.definition.title).toBe('Japón 2027');
    expect(savedTrips[0]!.definition.budgetGoal?.amount.amountMinor).toBe(150000);
    expect(savedTrips[0]!.definition.cover).not.toBeNull();
    const coverBlob = await files.get(savedTrips[0]!.definition.cover!.fileId);
    expect(coverBlob).not.toBeNull();
  });

  it('permite activar el switche "Pendiente de fechas" y guarda el viaje con fechas null', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(new Blob(['webp-bytes'], { type: 'image/webp' }), { status: 200 }),
    );

    const { fixture, trips } = await setup();

    const switchBtn = document.body.querySelector('#trip-dates-pending') as HTMLButtonElement;
    expect(switchBtn.getAttribute('aria-checked')).toBe('false');
    switchBtn.click();
    fixture.detectChanges();

    expect(switchBtn.getAttribute('aria-checked')).toBe('true');
    expect(document.body.querySelector('[data-testid="trip-date-range-trigger"]')).toBeNull();
    expect(document.body.querySelector('#trip-start-date')).toBeNull();

    const titleInput = document.body.querySelector('#trip-title') as HTMLInputElement;
    titleInput.value = 'Ruta abierta';
    titleInput.dispatchEvent(new Event('input'));

    const budgetInput = document.body.querySelector('#trip-budget-amount') as HTMLInputElement;
    budgetInput.value = '1200';
    budgetInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    const form = document.body.querySelector('#trip-form') as HTMLFormElement;
    form.dispatchEvent(new Event('submit', { cancelable: true }));
    await new Promise((r) => setTimeout(r, 40));
    fixture.detectChanges();

    const savedTrips = await trips.list();
    expect(savedTrips).toHaveLength(1);
    expect(savedTrips[0]!.definition.dates.start).toBeNull();
    expect(savedTrips[0]!.definition.dates.end).toBeNull();
  });

  it('al editar, cambiar la moneda y teclear la meta en el mismo guardado la guarda en la nueva moneda sin convertirla', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(new Blob(['webp-bytes'], { type: 'image/webp' }), { status: 200 }),
    );
    const { trips, createTrip } = await setup();
    const created = await createTrip.execute({
      title: 'Viaje USD',
      startDate: '2026-12-15' as never,
      endDate: '2026-12-22' as never,
      membersMin: 2,
      membersMax: 4,
      baseCurrency: 'USD',
      budgetGoal: { scope: 'person', amount: { amountMinor: 100_000, currency: 'USD' } },
      cover: null,
    });
    if (!created.ok) throw new Error('failed create');
    TestBed.resetTestingModule();

    const files = new InMemoryFileStorage();
    const clock = new FixedClock('2026-12-01T10:00:00.000Z');
    const ids = new SequentialIdGenerator();
    const tx = new ImmediateTransactionRunner();
    TestBed.configureTestingModule({
      imports: [TripFormDialogComponent],
      providers: [
        provideRouter([]),
        { provide: Clock, useValue: clock },
        { provide: CreateTrip, useValue: createTrip },
        { provide: UpdateTripDefinition, useValue: new UpdateTripDefinition(trips, clock) },
        { provide: GetTripQuery, useValue: new GetTripQuery(trips) },
        {
          provide: SetTripCover,
          useValue: new SetTripCover(trips, files, new FakeCompressor(), ids, clock, tx),
        },
        { provide: GetTripCoverQuery, useValue: new GetTripCoverQuery(files, trips) },
        { provide: ActivatedRoute, useValue: { snapshot: { url: [] } } },
      ],
    });
    const fixture = TestBed.createComponent(TripFormDialogComponent);
    fixture.componentRef.setInput('tripId', created.value.id);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    (fixture.componentInstance as unknown as { setBaseCurrency(v: string): void }).setBaseCurrency(
      'EUR',
    );
    const budgetInput = document.body.querySelector('#trip-budget-amount') as HTMLInputElement;
    budgetInput.value = '2000';
    budgetInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    const form = document.body.querySelector('#trip-form') as HTMLFormElement;
    form.dispatchEvent(new Event('submit', { cancelable: true }));
    await new Promise((r) => setTimeout(r, 40));
    fixture.detectChanges();

    const updated = await trips.get(created.value.id);
    expect(updated?.definition.baseCurrency).toBe('EUR');
    expect(updated?.definition.budgetGoal?.amount).toEqual({
      amountMinor: 200_000,
      currency: 'EUR',
    });
    expect(
      document.body.querySelector('[data-testid="trip-currency-notice"]')?.textContent,
    ).toContain('2.000,00');
  });

  it('al editar, teclear primero la meta y cambiar después la moneda también la guarda en la nueva moneda', async () => {
    const { trips, createTrip } = await setup();
    const created = await createTrip.execute({
      title: 'Viaje USD 2',
      startDate: '2026-12-15' as never,
      endDate: '2026-12-22' as never,
      membersMin: 2,
      membersMax: 4,
      baseCurrency: 'USD',
      budgetGoal: { scope: 'person', amount: { amountMinor: 100_000, currency: 'USD' } },
      cover: null,
    });
    if (!created.ok) throw new Error('failed create');
    TestBed.resetTestingModule();

    const files = new InMemoryFileStorage();
    const clock = new FixedClock('2026-12-01T10:00:00.000Z');
    const ids = new SequentialIdGenerator();
    const tx = new ImmediateTransactionRunner();
    TestBed.configureTestingModule({
      imports: [TripFormDialogComponent],
      providers: [
        provideRouter([]),
        { provide: Clock, useValue: clock },
        { provide: CreateTrip, useValue: createTrip },
        { provide: UpdateTripDefinition, useValue: new UpdateTripDefinition(trips, clock) },
        { provide: GetTripQuery, useValue: new GetTripQuery(trips) },
        {
          provide: SetTripCover,
          useValue: new SetTripCover(trips, files, new FakeCompressor(), ids, clock, tx),
        },
        { provide: GetTripCoverQuery, useValue: new GetTripCoverQuery(files, trips) },
        { provide: ActivatedRoute, useValue: { snapshot: { url: [] } } },
      ],
    });
    const fixture = TestBed.createComponent(TripFormDialogComponent);
    fixture.componentRef.setInput('tripId', created.value.id);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const budgetInput = document.body.querySelector('#trip-budget-amount') as HTMLInputElement;
    budgetInput.value = '2000';
    budgetInput.dispatchEvent(new Event('input'));
    (fixture.componentInstance as unknown as { setBaseCurrency(v: string): void }).setBaseCurrency(
      'EUR',
    );
    fixture.detectChanges();

    const form = document.body.querySelector('#trip-form') as HTMLFormElement;
    form.dispatchEvent(new Event('submit', { cancelable: true }));
    await new Promise((r) => setTimeout(r, 40));
    fixture.detectChanges();

    const updated = await trips.get(created.value.id);
    expect(updated?.definition.baseCurrency).toBe('EUR');
    expect(updated?.definition.budgetGoal?.amount).toEqual({
      amountMinor: 200_000,
      currency: 'EUR',
    });
  });

  it('al editar, cambiar solo la moneda sin tocar la meta mantiene la conversión D-33', async () => {
    const { trips, createTrip } = await setup();
    const created = await createTrip.execute({
      title: 'Viaje USD 3',
      startDate: '2026-12-15' as never,
      endDate: '2026-12-22' as never,
      membersMin: 2,
      membersMax: 4,
      baseCurrency: 'USD',
      budgetGoal: { scope: 'person', amount: { amountMinor: 100_000, currency: 'USD' } },
      cover: null,
    });
    if (!created.ok) throw new Error('failed create');
    TestBed.resetTestingModule();

    const files = new InMemoryFileStorage();
    const clock = new FixedClock('2026-12-01T10:00:00.000Z');
    const ids = new SequentialIdGenerator();
    const tx = new ImmediateTransactionRunner();
    TestBed.configureTestingModule({
      imports: [TripFormDialogComponent],
      providers: [
        provideRouter([]),
        { provide: Clock, useValue: clock },
        { provide: CreateTrip, useValue: createTrip },
        { provide: UpdateTripDefinition, useValue: new UpdateTripDefinition(trips, clock) },
        { provide: GetTripQuery, useValue: new GetTripQuery(trips) },
        {
          provide: SetTripCover,
          useValue: new SetTripCover(trips, files, new FakeCompressor(), ids, clock, tx),
        },
        { provide: GetTripCoverQuery, useValue: new GetTripCoverQuery(files, trips) },
        { provide: ActivatedRoute, useValue: { snapshot: { url: [] } } },
      ],
    });
    const fixture = TestBed.createComponent(TripFormDialogComponent);
    fixture.componentRef.setInput('tripId', created.value.id);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    (fixture.componentInstance as unknown as { setBaseCurrency(v: string): void }).setBaseCurrency(
      'EUR',
    );
    fixture.detectChanges();

    const form = document.body.querySelector('#trip-form') as HTMLFormElement;
    form.dispatchEvent(new Event('submit', { cancelable: true }));
    await new Promise((r) => setTimeout(r, 40));
    fixture.detectChanges();

    const updated = await trips.get(created.value.id);
    expect(updated?.definition.baseCurrency).toBe('EUR');
    expect(updated?.definition.budgetGoal?.amount).toEqual({
      amountMinor: 92_593,
      currency: 'EUR',
    });
  });

  it('elige inicio y regreso desde el selector unificado y los guarda en el viaje', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(new Blob(['webp-bytes'], { type: 'image/webp' }), { status: 200 }),
    );
    const { fixture, trips } = await setup();

    const titleInput = document.body.querySelector('#trip-title') as HTMLInputElement;
    titleInput.value = 'Rango unificado';
    titleInput.dispatchEvent(new Event('input'));

    const trigger = document.body.querySelector(
      '[data-testid="trip-date-range-trigger"]',
    ) as HTMLButtonElement;
    trigger.click();
    fixture.detectChanges();

    (document.body.querySelector('button[data-iso="2026-12-10"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    (document.body.querySelector('button[data-iso="2026-12-18"]') as HTMLButtonElement).click();
    fixture.detectChanges();

    const form = document.body.querySelector('#trip-form') as HTMLFormElement;
    form.dispatchEvent(new Event('submit', { cancelable: true }));
    await new Promise((r) => setTimeout(r, 40));

    const saved = await trips.list();
    expect(saved).toHaveLength(1);
    expect(saved[0]!.definition.dates).toEqual({
      start: '2026-12-10',
      end: '2026-12-18',
    });
  });
});
