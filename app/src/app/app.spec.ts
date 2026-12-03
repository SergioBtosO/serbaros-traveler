import { TestBed } from '@angular/core/testing';
import { DomainEventPublisher } from '@/shared/kernel/application/domain-event-publisher';
import { RecordingEventPublisher } from '@/shared/kernel/testing/recording-event-publisher';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import {
  BookingGateRepository,
  BookingItemRepository,
} from '@/features/bookings/application/booking-ports';
import { LegacyBookingPayloadReader } from '@/features/bookings/application/legacy-booking-payload-reader';
import {
  InMemoryBookingGateRepository,
  InMemoryBookingItemRepository,
  StubLegacyBookingPayloadReader,
} from '@/features/bookings/testing/in-memory-bookings';
import {
  PaymentRepository,
  PaymentsMigrationLog,
  TripExchangeRatesRepository,
} from '@/features/finance/application/finance-ports';
import { CommonFundRepository } from '@/features/finance/application/fund-ports';
import { LegacyFinancePayloadReader } from '@/features/finance/application/legacy-finance-payload-reader';
import { InMemoryCommonFundRepository } from '@/features/finance/testing/in-memory-fund';
import {
  InMemoryLegacyFinancePayloadReader,
  InMemoryPaymentRepository,
  InMemoryPaymentsMigrationLog,
  InMemoryTripExchangeRatesRepository,
} from '@/features/finance/testing/in-memory-saldos';
import { TripPlanRepository } from '@/features/planning/application/trip-plan-repository';
import { InMemoryTripPlanRepository } from '@/features/planning/testing/in-memory-trip-plan-repository';
import { TravelerProfileRepository } from '@/features/profile/application/traveler-profile-repository';
import { provideProfileFeature } from '@/features/profile/profile.providers';
import { InMemoryTravelerProfileRepository } from '@/features/profile/testing/in-memory-traveler-profile-repository';
import { SAMPLE_PROFILE } from '@/features/profile/testing/traveler-profile-repository.contract';
import { TripRepository } from '@/features/trips/application/trip-repository';
import { InMemoryTripRepository } from '@/features/trips/testing/in-memory-trip-repository';
import { sampleTrip } from '@/features/trips/testing/trip-fixtures';
import { provideZard } from '@/shared/core/provider/providezard';
import { ActivityLog } from '@/shared/kernel/application/activity-log';
import { Clock } from '@/shared/kernel/application/clock';
import { IdGenerator } from '@/shared/kernel/application/id-generator';
import { LocalStoreStatus } from '@/shared/kernel/application/local-store-status';
import { FileStorage } from '@/shared/kernel/application/file-storage';
import { TransactionRunner } from '@/shared/kernel/application/transaction-runner';
import { TripScopedDataEraser } from '@/shared/kernel/application/trip-scoped-data-eraser';
import { FixedClock } from '@/shared/kernel/testing/fixed-clock';
import { ImmediateTransactionRunner } from '@/shared/kernel/testing/immediate-transaction-runner';
import { InMemoryFileStorage } from '@/shared/kernel/testing/in-memory-file-storage';
import { RecordingTripScopedDataEraser } from '@/shared/kernel/testing/recording-trip-scoped-data-eraser';
import { ManualLocalStoreStatus } from '@/shared/kernel/testing/manual-local-store-status';
import { RecordingActivityLog } from '@/shared/kernel/testing/recording-activity-log';
import { SequentialIdGenerator } from '@/shared/kernel/testing/sequential-id-generator';
import { routes } from './app.routes';
import { ImageCompressor } from '@/shared/kernel/application/image-compressor';
import {
  AgendaEntryRepository,
  ExperienceRepository,
} from '@/features/agenda/application/agenda-repositories';
import { AgendaMigrationLog } from '@/features/agenda/application/agenda-migration-log';
import { LegacyAgendaPayloadReader } from '@/features/agenda/application/legacy-agenda-payload-reader';
import {
  FakeImageCompressor,
  FakeLegacyAgendaPayloadReader,
  InMemoryAgendaEntryRepository,
  InMemoryAgendaMigrationLog,
  InMemoryExperienceRepository,
} from '@/features/agenda/testing/agenda-doubles';
import { SHELL_FEATURE_PROVIDERS, shellRoutes } from './core/shell/shell.routes';
import type { Routes } from '@angular/router';

/**
 * Las rutas reales, pero la ruta diferida del shell carga sus features con dobles en memoria al
 * final de sus `providers` (el último proveedor de un token gana).
 */
function withTestShell(appRoutes: Routes, trips: InMemoryTripRepository): Routes {
  return appRoutes.map((route) =>
    route.path === '' && route.loadChildren
      ? {
          ...route,
          loadChildren: () =>
            shellRoutes([
              ...SHELL_FEATURE_PROVIDERS,
              { provide: TripRepository, useValue: trips },
              { provide: TripPlanRepository, useValue: new InMemoryTripPlanRepository() },
              // Reservas (S05): partidas y puerta en memoria, sin payload legacy pendiente.
              { provide: BookingGateRepository, useValue: new InMemoryBookingGateRepository() },
              { provide: BookingItemRepository, useValue: new InMemoryBookingItemRepository() },
              { provide: LegacyBookingPayloadReader, useClass: StubLegacyBookingPayloadReader },
              { provide: TransactionRunner, useClass: ImmediateTransactionRunner },
              { provide: FileStorage, useClass: InMemoryFileStorage },
              { provide: TripScopedDataEraser, useClass: RecordingTripScopedDataEraser },
              { provide: AgendaEntryRepository, useClass: InMemoryAgendaEntryRepository },
              { provide: ExperienceRepository, useClass: InMemoryExperienceRepository },
              { provide: AgendaMigrationLog, useClass: InMemoryAgendaMigrationLog },
              { provide: LegacyAgendaPayloadReader, useClass: FakeLegacyAgendaPayloadReader },
              { provide: ImageCompressor, useClass: FakeImageCompressor },
              // Finanzas (S06): pagos, tasas y migración en memoria.
              { provide: ActivityLog, useClass: RecordingActivityLog },
              { provide: CommonFundRepository, useClass: InMemoryCommonFundRepository },
              { provide: PaymentRepository, useClass: InMemoryPaymentRepository },
              { provide: PaymentsMigrationLog, useClass: InMemoryPaymentsMigrationLog },
              {
                provide: TripExchangeRatesRepository,
                useClass: InMemoryTripExchangeRatesRepository,
              },
              {
                provide: LegacyFinancePayloadReader,
                useClass: InMemoryLegacyFinancePayloadReader,
              },
            ]),
        }
      : route,
  );
}

/** App completa con el perfil en memoria (sin IndexedDB). */
async function boot(
  profile = SAMPLE_PROFILE as typeof SAMPLE_PROFILE | null,
  trips = new InMemoryTripRepository(),
) {
  localStorage.clear();
  const repository = new InMemoryTravelerProfileRepository(profile);
  TestBed.configureTestingModule({
    providers: [
      provideRouter(withTestShell(routes, trips), withComponentInputBinding()),
      provideZard(),
      provideProfileFeature(),
      { provide: TravelerProfileRepository, useValue: repository },
      { provide: Clock, useClass: FixedClock },
      { provide: IdGenerator, useClass: SequentialIdGenerator },
      { provide: LocalStoreStatus, useClass: ManualLocalStoreStatus },
      { provide: DomainEventPublisher, useClass: RecordingEventPublisher },
    ],
  });
  const harness = await RouterTestingHarness.create();
  /** Navega y deja estable la vista (el título se actualiza en NavigationEnd). */
  const go = async (url: string) => {
    await harness.navigateByUrl(url);
    await harness.fixture.whenStable();
    harness.detectChanges();
    return harness.routeNativeElement!;
  };
  return { harness, repository, go };
}

const text = (el: Element | null) => el?.textContent?.replace(/\s+/g, ' ').trim() ?? '';

describe('App: rutas y shell', () => {
  it('sin Viajero, cualquier ruta lleva a la portada (requireTraveler)', async () => {
    const { harness } = await boot(null);
    await harness.navigateByUrl('/viajes');
    expect(text(harness.routeNativeElement?.querySelector('h1') ?? null)).toBe(
      'Una app para planificar, reservar y repartir tu viaje en grupo',
    );
  });

  it('con Viajero, la portada redirige al inicio', async () => {
    const { harness } = await boot();
    await harness.navigateByUrl('/bienvenida');
    expect(text(harness.routeNativeElement?.querySelector('h1') ?? null)).toBe('Inicio');
  });

  it('el menú principal tiene las secciones del dashboard del legacy', async () => {
    const { harness } = await boot();
    await harness.navigateByUrl('/');
    const nav = harness.routeNativeElement?.querySelector('nav[aria-label="Menú principal"]');
    expect([...(nav?.querySelectorAll('a') ?? [])].map(text)).toEqual([
      'Inicio',
      'Viajes',
      'Finanzas',
      'Estadísticas',
      'Notificaciones',
      'Mi perfil',
    ]);
  });

  it('la barra inferior de móvil tiene Inicio, Viajes, Notificaciones y Perfil', async () => {
    const { harness } = await boot();
    await harness.navigateByUrl('/');
    const nav = harness.routeNativeElement?.querySelector('nav[aria-label="Navegación inferior"]');
    expect([...(nav?.querySelectorAll('a') ?? [])].map(text)).toEqual([
      'Inicio',
      'Viajes',
      'Notificaciones',
      'Perfil',
    ]);
  });

  it('el título de la cabecera sigue a la ruta y marca la sección activa', async () => {
    const { go } = await boot();
    const root = await go('/notificaciones');
    expect(text(root.querySelector('header h1'))).toBe('Notificaciones');
    const active = root.querySelector('nav[aria-label="Menú principal"] [aria-current="page"]');
    expect(text(active)).toBe('Notificaciones');
  });

  it('el inicio muestra el saludo y el estado vacío sin viajes', async () => {
    const { go } = await boot();
    const root = await go('/');
    expect(text(root)).toContain(`Hola, ${SAMPLE_PROFILE.name}`);
    expect(text(root)).toContain('Aún no tienes viajes creados.');
  });

  it('el perfil renderiza las tarjetas con encabezados h3 (m6)', async () => {
    const { go } = await boot();
    const root = await go('/perfil');
    expect([...root.querySelectorAll('h3')].map(text)).toEqual([
      'Tus datos',
      'Apariencia',
      'Respaldo y datos',
      'Sesión',
      'Acerca de',
    ]);
    expect(text(root)).toContain('1.0.0');
  });

  it('un enlace interno al espacio del viaje abre su fase', async () => {
    const { go } = await boot();
    const root = await go('/viajes/t1/reservas');
    expect(text(root.querySelector('header h1'))).toBe('Reservas');
    expect(
      text(root.querySelector('nav[aria-label="Fases del viaje"] [aria-current="page"]')),
    ).toBe('Reservas');
  });

  it('el espacio de un viaje real muestra su título y «Editar viaje» (TV1-019)', async () => {
    const trip = sampleTrip(1);
    const { go } = await boot(SAMPLE_PROFILE, new InMemoryTripRepository([trip]));
    const root = await go(`/viajes/${trip.id}/agenda`);
    await new Promise((resolve) => setTimeout(resolve));
    await go(`/viajes/${trip.id}/agenda`);
    expect(text(root.querySelector('[data-testid="workspace-trip-title"]'))).toBe('Japón');
    expect(root.querySelector('a[href$="(modal:editar-viaje/' + trip.id + ')"]')).not.toBeNull();
  });

  it('el espacio de un viaje que no existe lo dice en lugar de abrir la fase', async () => {
    const { go } = await boot();
    const root = await go('/viajes/no-existe/agenda');
    await new Promise((resolve) => setTimeout(resolve));
    await go('/viajes/no-existe/agenda');
    expect(text(root.querySelector('[role="alert"] h1'))).toBe('Este viaje no existe');
  });

  it('el menú lateral flotante incluye el logo completo al expandir y el símbolo T al replegarse', async () => {
    const { go } = await boot();
    const root = await go('/');
    const sidebar = root.querySelector('z-sidebar');
    const sidebarLogo = root.querySelector(
      'z-sidebar-header a[aria-label="Traveler, ir al inicio"]',
    );
    const expanded = sidebarLogo?.querySelector(
      '.group-data-\\[collapsible\\=icon\\]\\:hidden svg',
    );
    const collapsed = sidebarLogo?.querySelector(
      '.hidden.group-data-\\[collapsible\\=icon\\]\\:inline-flex svg',
    );
    expect(sidebar?.getAttribute('data-variant')).toBe('floating');
    expect(expanded?.getAttribute('viewBox')).toBe('-4 2.17 427.2 98.95');
    expect(expanded?.getAttribute('height')).toBe('48');
    expect(collapsed?.getAttribute('viewBox')).toBe('0 3 76 62');
    expect(collapsed?.getAttribute('height')).toBe('26');
  });

  it('RN-65: renombrar el Viajero en /perfil actualiza al integrante enlazado en sus viajes', async () => {
    const base = sampleTrip(1);
    const trip = {
      ...base,
      members: [{ ...base.members[0], travelerProfileId: SAMPLE_PROFILE.id }],
    };
    const trips = new InMemoryTripRepository([trip]);
    const { go } = await boot(SAMPLE_PROFILE, trips);
    const root = await go('/perfil');
    const input = root.querySelector<HTMLInputElement>('#profile-name')!;
    input.value = 'Nombre Nuevo';
    input.dispatchEvent(new Event('input'));
    root.querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit'));
    await new Promise((resolve) => setTimeout(resolve));
    expect((await trips.get(trip.id))?.members[0].name).toBe('Nombre Nuevo');
  });
});
