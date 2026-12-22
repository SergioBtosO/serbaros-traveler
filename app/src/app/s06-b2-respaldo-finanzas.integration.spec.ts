import { EnvironmentInjector, createEnvironmentInjector } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { provideAgendaFeature } from '@/features/agenda/agenda.providers';
import { ConsumeLegacyAgendaPayload } from '@/features/agenda/application/consume-legacy-agenda.use-case';
import {
  SaveBookingItem,
  SetGateCheck,
  SyncRouteBookings,
} from '@/features/bookings/application/booking.use-cases';
import { BookingItemRepository } from '@/features/bookings/application/booking-ports';
import { provideBookingsFeature } from '@/features/bookings/bookings.providers';
import { activityKey, lodgingKey } from '@/features/bookings/domain/booking-people';
import { CreateBookingExpense } from '@/features/bookings/public-api';
import { ApplyImport } from '@/features/data-portability/application/apply-import.use-case';
import { ExportBackup } from '@/features/data-portability/application/export-backup.use-case';
import { PreviewImport } from '@/features/data-portability/application/preview-import.use-case';
import { RestoreBackup } from '@/features/data-portability/application/restore-backup.use-case';
import {
  prepareTrips,
  snapshotCurrentData,
} from '@/features/data-portability/application/trip-preparation';
import {
  NATIVE_VERSION,
  type ExportOptions,
} from '@/features/data-portability/domain/backup-format';
import { MAX_RECEIPT_BYTES } from '@/features/data-portability/domain/import-limits';
import type { ImportStrategy } from '@/features/data-portability/domain/import-plan';
import { countTrip, type PortableTrip } from '@/features/data-portability/domain/portable-trip';
import { DexieMigrationLog } from '@/features/data-portability/infrastructure/dexie/dexie-migration-log';
import { DexieTripDataGateway } from '@/features/data-portability/infrastructure/dexie/dexie-trip-data-gateway';
import { JsonLegacyFormatReader } from '@/features/data-portability/infrastructure/legacy-format/json-legacy-format-reader';
import { providePendingTripPayloads } from '@/features/data-portability/pending-payload.providers';
import {
  InMemoryBackupStore,
  InMemoryLegacyStorageReader,
  InMemoryProfileGateway,
  RecordingFileExporter,
  TestHasher,
} from '@/features/data-portability/testing/in-memory-portability-doubles';
import { FIXTURES, NOW } from '@/features/data-portability/testing/legacy-fixtures';
import { SetTripExchangeRates } from '@/features/finance/application/exchange-rate.use-cases';
import {
  PaymentRepository,
  PaymentsMigrationLog,
  TripExchangeRatesRepository,
} from '@/features/finance/application/finance-ports';
import { CommonFundRepository } from '@/features/finance/application/fund-ports';
import {
  Contribute,
  FundWorkspace,
  SetFundClosed,
} from '@/features/finance/application/fund.use-cases';
import { GetTripBalanceQuery } from '@/features/finance/application/get-trip-balance.query';
import { RegisterPayment } from '@/features/finance/application/payment.use-cases';
import { PaymentsWorkspace } from '@/features/finance/application/payments-workspace';
import { provideFinanceFeature } from '@/features/finance/finance.providers';
import { ExportTripFinance } from '@/features/finance/public-api';
import { providePlanningFeature } from '@/features/planning/planning.providers';
import { GetTripPlanQuery } from '@/features/planning/public-api';
import { provideProfileFeature } from '@/features/profile/profile.providers';
import { DuplicateTrip } from '@/features/trips/application/duplicate-trip.use-case';
import { provideTripsFeature } from '@/features/trips/trips.providers';
import { TravelerDb } from '@/shared/infrastructure/db/traveler-db';
import { useBlobSafeStructuredClone } from '@/shared/infrastructure/files/testing/blob-safe-clone';
import { blobBytes, syntheticFile } from '@/shared/infrastructure/files/testing/synthetic-files';
import { provideSharedInfrastructure } from '@/shared/infrastructure/shared-infrastructure.providers';
import { Clock } from '@/shared/kernel/application/clock';
import { FileStorage } from '@/shared/kernel/application/file-storage';
import type { TripId } from '@/shared/kernel/domain/ids';
import type { LocalDate } from '@/shared/kernel/domain/time';
import { FixedClock } from '@/shared/kernel/testing/fixed-clock';
import { SequentialIdGenerator } from '@/shared/kernel/testing/sequential-id-generator';

/**
 * Integración B2 de S06 (adenda S06 de ADR-005):
 * el respaldo v6 exporta pagos (con recibo según D-27/D-46), tasas propias (D-48), fondo común
 * (aportes, cierre y `legacyImport` D-55) y la marca de consumo `localStorage#finance-payments-v1`
 * sin duplicar ni perder nada; el eraser limpia la marca al borrar el viaje; los snapshots
 * `pre-restore` conservan las finanzas y los netos de Balance coinciden antes y después.
 */
let n = 0;
function setup() {
  const clock = new FixedClock(NOW);
  const db = new TravelerDb(`s06-b2-finance-${++n}`, {
    indexedDB: new IDBFactory(),
    IDBKeyRange,
  });
  const injector = createEnvironmentInjector(
    [
      provideSharedInfrastructure(),
      { provide: TravelerDb, useValue: db },
      { provide: Clock, useValue: clock },
      provideProfileFeature(),
      provideTripsFeature(),
      providePlanningFeature(),
      provideBookingsFeature(),
      providePendingTripPayloads(),
      provideAgendaFeature(),
      provideFinanceFeature(),
      DexieTripDataGateway,
      DexieMigrationLog,
    ],
    TestBed.inject(EnvironmentInjector),
  );
  const gateway = injector.get(DexieTripDataGateway);
  const reader = new JsonLegacyFormatReader();
  const hasher = new TestHasher();
  const profiles = new InMemoryProfileGateway(null);
  const backups = new InMemoryBackupStore();
  const ids = new SequentialIdGenerator();
  const exporter = new RecordingFileExporter();
  const storage = new InMemoryLegacyStorageReader({});
  return {
    db,
    ids,
    injector,
    gateway,
    reader,
    backups,
    exporter,
    files: injector.get(FileStorage),
    setGateCheck: injector.get(SetGateCheck),
    saveBooking: injector.get(SaveBookingItem),
    syncRoute: injector.get(SyncRouteBookings),
    getPlan: injector.get(GetTripPlanQuery),
    duplicate: injector.get(DuplicateTrip),
    bookingItemsRepo: injector.get(BookingItemRepository),
    createExpense: injector.get(CreateBookingExpense),
    consumeAgenda: injector.get(ConsumeLegacyAgendaPayload),
    paymentsWorkspace: injector.get(PaymentsWorkspace),
    paymentsRepo: injector.get(PaymentRepository),
    paymentsLog: injector.get(PaymentsMigrationLog),
    fundWorkspace: injector.get(FundWorkspace),
    fundsRepo: injector.get(CommonFundRepository),
    registerPayment: injector.get(RegisterPayment),
    contribute: injector.get(Contribute),
    setFundClosed: injector.get(SetFundClosed),
    setRates: injector.get(SetTripExchangeRates),
    ratesRepo: injector.get(TripExchangeRatesRepository),
    balanceQuery: injector.get(GetTripBalanceQuery),
    exportFinance: injector.get(ExportTripFinance),
    exportBackup: new ExportBackup(gateway, profiles, hasher, exporter, clock),
    preview: new PreviewImport(reader, gateway, clock),
    apply: new ApplyImport(gateway, profiles, backups, storage, hasher, ids, clock),
    restore: new RestoreBackup(
      backups,
      reader,
      gateway,
      profiles,
      injector.get(DexieMigrationLog),
      hasher,
      ids,
      clock,
    ),
    snapshot: (reason: 'pre-import' | 'pre-restore' | 'manual' = 'pre-import') =>
      snapshotCurrentData({
        gateway,
        profiles,
        backups,
        hasher,
        id: ids.next(),
        now: NOW,
        reason,
      }),
  };
}
type Env = ReturnType<typeof setup>;

const ITALIA = FIXTURES.exportUnificado.trips[0]!;
const ALL: ExportOptions = { includePersonalData: true, includeAttachments: true };
const DEFAULT: ExportOptions = { includePersonalData: false, includeAttachments: false };

async function seeded(env: Env): Promise<TripId> {
  const parsed = env.reader.parseFile(
    JSON.stringify({ ...FIXTURES.exportUnificado, trips: [ITALIA] }),
    NOW,
  );
  if (!parsed.ok) throw new Error(parsed.error.code);
  const { trips } = await prepareTrips(
    parsed.value.trips,
    { kind: 'fresh', ids: env.ids },
    () => null,
  );
  const { trips: conformed } = await env.gateway.conform(trips);
  await env.gateway.apply({ put: conformed, delete: [] });
  return conformed[0]!.id as TripId;
}

async function consumeBookings(env: Env, tripId: TripId) {
  const r = await env.setGateCheck.execute({ tripId, check: 'membersConfirmed', value: true });
  if (!r.ok) throw new Error(r.error.code);
}

async function exported(env: Env, options: ExportOptions): Promise<string> {
  const r = await env.exportBackup.execute(options);
  if (!r.ok) throw new Error(r.error.code);
  return env.exporter.files.at(-1)!.content;
}

async function importText(env: Env, text: string, strategy: ImportStrategy = { kind: 'copy' }) {
  const plan = await env.preview.execute({ text, sizeBytes: text.length });
  if (!plan.ok) throw new Error(plan.error.code);
  const applied = await env.apply.execute(plan.value, strategy);
  if (!applied.ok) throw new Error(applied.error.code);
  return { plan: plan.value, applied: applied.value };
}

async function deleteAll(env: Env) {
  const all = await env.gateway.list();
  await env.gateway.apply({ put: [], delete: all.map((t) => t.id) });
}

function canonical(trip: PortableTrip): string {
  const seen = new Map<string, string>();
  return JSON.stringify(trip).replace(
    /[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/gi,
    (u) => {
      if (!seen.has(u)) seen.set(u, `#${seen.size}`);
      return seen.get(u)!;
    },
  );
}

const tripsIn = (text: string): PortableTrip[] =>
  (JSON.parse(text) as { trips: PortableTrip[] }).trips;

const memberNets = async (env: Env, tripId: TripId) => {
  const bal = (await env.balanceQuery.execute(tripId))!;
  return bal.members.map((m, i) => ({
    name: m.name,
    net: bal.settlement.balances[i]!.net.amountMinor,
  }));
};

describe('S06 · B2: respaldo y restauración de finanzas (ADR-005)', () => {
  useBlobSafeStructuredClone();

  it('round-trip exportar → borrar → importar → exportar sin duplicados ni pérdidas y netos de Balance iguales', async () => {
    const env = setup();
    try {
      const tripId = await seeded(env);
      await consumeBookings(env, tripId);
      const agendaConsumed = await env.consumeAgenda.execute(tripId);
      if (!agendaConsumed.ok) throw new Error(agendaConsumed.error.code);
      await env.setRates.execute({
        tripId,
        rates: { USD: '1.15', COP: '4800' },
      });

      const bal0 = (await env.balanceQuery.execute(tripId))!;
      const [m1, m2] = bal0.members;
      const receiptBlob = syntheticFile('application/pdf', 200);
      const reg = await env.registerPayment.execute({
        tripId,
        payment: {
          from: m2!.id,
          to: m1!.id,
          amount: { amountMinor: 2500, currency: 'USD' },
          type: 'partial',
          date: '2027-05-22' as LocalDate,
          method: 'Tarjeta',
          notes: 'Con recibo PDF',
        },
        receipt: { file: receiptBlob, name: 'vuelo.pdf' },
      });
      if (!reg.ok) throw new Error(reg.error.code);

      const contrib = await env.contribute.execute({
        tripId,
        memberId: m2!.id,
        amount: { amountMinor: 4000, currency: 'EUR' },
        date: '2027-05-03' as LocalDate,
        method: 'Bizum',
        notes: 'Aporte V1',
      });
      if (!contrib.ok) throw new Error(contrib.error.code);
      await env.setFundClosed.execute({ tripId, closed: true });

      const netsBefore = await memberNets(env, tripId);
      expect(netsBefore.reduce((s, x) => s + x.net, 0)).toBe(0);

      const first = await exported(env, ALL);
      expect(JSON.parse(first).version).toBe(NATIVE_VERSION);
      const [a] = tripsIn(first);
      expect(a!.v1?.finance?.payments).toHaveLength(3);
      expect(a!.v1?.finance?.exchangeRates).not.toBeNull();
      expect(a!.v1?.finance?.commonFund).not.toBeNull();
      expect(a!.v1?.finance?.paymentsMigration).not.toBeNull();
      // Lo consumido ya no sale en el payload visible.
      expect(a!.booking.payments).toEqual([]);
      expect(a!.booking.fund).toEqual({ closed: false, contributions: [] });
      expect(countTrip(a!).payments).toBe(3);
      expect(countTrip(a!).contributions).toBe(3);

      // Borrar el viaje limpia tablas y también la marca localStorage#finance-payments-v1.
      await deleteAll(env);
      expect(await env.db.payments.count()).toBe(0);
      expect(await env.db.commonFunds.count()).toBe(0);
      expect(await env.db.tripExchangeRates.count()).toBe(0);
      expect(await env.db.migrations.count()).toBe(0);

      // Importar como copia.
      await importText(env, first);
      const second = await exported(env, ALL);
      const [b] = tripsIn(second);
      expect(countTrip(b!)).toEqual(countTrip(a!));

      const { legacy: la, history: ha, ...ra } = a!;
      const { legacy: lb, history: hb, ...rb } = b!;
      expect(hb).toHaveLength(ha.length);
      expect(canonical(rb as PortableTrip)).toEqual(canonical(ra as PortableTrip));
      expect(Object.values(lb!.idMap)).toEqual(expect.arrayContaining(Object.values(la!.idMap)));

      const copyId = (await env.gateway.list())[0]!.id as TripId;
      // Abrir Balance y Workspace no reconsume el payload ni duplica nada.
      expect(await env.paymentsWorkspace.list(copyId)).toHaveLength(3);
      expect((await env.fundWorkspace.read(copyId)).stored).toBe(true);
      expect(await memberNets(env, copyId)).toEqual(netsBefore);

      // El recibo del pago V1 conserva sus bytes en FileStorage con un nuevo FileId.
      const copiedPdfPayment = (await env.paymentsRepo.listByTrip(copyId)).find(
        (p) => p.receiptName === 'vuelo.pdf',
      )!;
      expect(copiedPdfPayment.receipt).not.toBeNull();
      expect(copiedPdfPayment.receipt!.fileId).not.toBe(reg.value.receipt!.fileId);
      expect(await blobBytes((await env.files.get(copiedPdfPayment.receipt!.fileId))!)).toEqual(
        await blobBytes(receiptBlob),
      );
    } finally {
      await env.db.delete();
    }
  });

  it('payload a medio consumir: solo pagos consumidos o solo fondo consumido', async () => {
    for (const part of ['payments', 'fund'] as const) {
      const env = setup();
      try {
        const tripId = await seeded(env);
        await consumeBookings(env, tripId);
        if (part === 'payments') {
          await env.paymentsWorkspace.ensureConsumed(tripId);
        } else {
          await env.setFundClosed.execute({ tripId, closed: true });
        }
        const netsBefore = await memberNets(env, tripId);

        const text = await exported(env, ALL);
        const [trip] = tripsIn(text);
        if (part === 'payments') {
          expect(trip!.booking.payments).toEqual([]);
          expect(trip!.booking.fund.contributions).toHaveLength(2);
          expect(trip!.v1?.finance?.paymentsMigration).not.toBeNull();
          expect(trip!.v1?.finance?.commonFund).toBeNull();
        } else {
          expect(trip!.booking.payments).toHaveLength(2);
          expect(trip!.booking.fund).toEqual({ closed: false, contributions: [] });
          expect(trip!.v1?.finance?.paymentsMigration).toBeNull();
          expect(trip!.v1?.finance?.commonFund).not.toBeNull();
        }

        await deleteAll(env);
        await importText(env, text);
        const newId = (await env.gateway.list())[0]!.id as TripId;
        expect(await memberNets(env, newId)).toEqual(netsBefore);
        // La parte pendiente sigue pendiente y se consume exactamente una vez cuando toque.
        if (part === 'payments') {
          await env.setFundClosed.execute({ tripId: newId, closed: true });
          expect((await env.fundsRepo.get(newId))?.contributions).toHaveLength(2);
        } else {
          await env.paymentsWorkspace.ensureConsumed(newId);
          expect(await env.paymentsRepo.listByTrip(newId)).toHaveLength(2);
        }
        expect(await env.db.payments.count()).toBe(2);
        expect((await env.fundsRepo.get(newId))?.contributions).toHaveLength(2);
      } finally {
        await env.db.delete();
      }
    }
  });

  it('reimportar dos veces (reemplazo y copia) no duplica pagos ni aportes y mantiene netos = 0', async () => {
    const env = setup();
    try {
      const tripId = await seeded(env);
      await consumeBookings(env, tripId);
      await env.paymentsWorkspace.ensureConsumed(tripId);
      await env.setFundClosed.execute({ tripId, closed: false });
      const netsBefore = await memberNets(env, tripId);

      const text = await exported(env, ALL);

      // Reemplazar todo dos veces.
      await importText(env, text, { kind: 'replace-all', confirmed: true });
      await importText(env, text, { kind: 'replace-all', confirmed: true });
      expect(await env.db.payments.count()).toBe(2);
      const replacedId = (await env.gateway.list())[0]!.id as TripId;
      expect((await env.fundsRepo.get(replacedId))?.contributions).toHaveLength(2);
      expect(await memberNets(env, replacedId)).toEqual(netsBefore);

      // Reemplazar coincidentes dos veces.
      const replaceMatching = async () => {
        const plan = await env.preview.execute({ text, sizeBytes: text.length });
        if (!plan.ok) throw new Error(plan.error.code);
        const sourceIds = plan.value.candidates.map((c) => c.sourceId);
        const r = await env.apply.execute(plan.value, { kind: 'replace-matching', sourceIds });
        if (!r.ok) throw new Error(r.error.code);
        return (await env.gateway.list())[0]!.id as TripId;
      };
      const r1 = await replaceMatching();
      const r2 = await replaceMatching();
      expect(r2).toBe(r1);
      expect(await env.db.payments.count()).toBe(2);
      expect(await memberNets(env, r2)).toEqual(netsBefore);

      // Importar como copia dos veces → 3 viajes en total, todos con netos = 0 e ids propios.
      await importText(env, text, { kind: 'copy' });
      await importText(env, text, { kind: 'copy' });
      const list = await env.gateway.list();
      expect(list).toHaveLength(3);
      expect(await env.db.payments.count()).toBe(6);
      for (const t of list) {
        expect(await memberNets(env, t.id as TripId)).toEqual(netsBefore);
      }
    } finally {
      await env.db.delete();
    }
  });

  it('sin «incluir adjuntos» excluye los recibos; un recibo > 5 MB se omite con aviso sin abortar', async () => {
    const env = setup();
    try {
      const tripId = await seeded(env);
      await env.paymentsWorkspace.ensureConsumed(tripId);
      const r = await env.exportBackup.execute(DEFAULT);
      if (!r.ok) throw new Error(r.error.code);
      expect(r.value.excluded.attachments).toBeGreaterThan(0);
      const [stripped] = tripsIn(env.exporter.files.at(-1)!.content);
      expect(
        stripped!.v1!.finance!.payments.every((p) => p.receipt === null && !p.receiptData),
      ).toBe(true);

      // Con recibo > 5 MB en el JSON: se omite el recibo con ATTACHMENT_DROPPED y el pago entra.
      const full = JSON.parse(await exported(env, ALL)) as { trips: PortableTrip[] };
      const trip = full.trips[0]!;
      const huge = `data:application/pdf;base64,JVBERi0${'A'.repeat(Math.ceil(((MAX_RECEIPT_BYTES + 1024) * 4) / 3))}`;
      const tampered = JSON.stringify({
        ...full,
        trips: [
          {
            ...trip,
            v1: {
              ...trip.v1,
              finance: {
                ...trip.v1!.finance!,
                payments: trip.v1!.finance!.payments.map((p, i) =>
                  i === 0 ? { ...p, receiptData: huge } : p,
                ),
              },
            },
          },
        ],
      });
      await deleteAll(env);
      const { applied } = await importText(env, tampered);
      expect(applied.warnings.map((w) => w.code)).toContain('ATTACHMENT_DROPPED');
      const newId = applied.written[0]! as TripId;
      expect(await env.paymentsRepo.listByTrip(newId)).toHaveLength(2);
    } finally {
      await env.db.delete();
    }
  });

  it('snapshot pre-restore conserva las finanzas (pagos, recibos, tasas, fondo y marca) y M3 funciona', async () => {
    const env = setup();
    try {
      const tripId = await seeded(env);
      await consumeBookings(env, tripId);
      const beforeSnapId = await env.snapshot('manual');

      // Después del snapshot: consumir pagos y fondo, fijar tasas y registrar pago V1 con recibo.
      await env.setRates.execute({ tripId, rates: { USD: '1.25', COP: '4900' } });
      await env.paymentsWorkspace.ensureConsumed(tripId);
      await env.setFundClosed.execute({ tripId, closed: true });
      const withFinanceSnapId = await env.snapshot('manual');
      const withFinanceExport = await env.gateway.exportAll();
      const netsWithFinance = await memberNets(env, tripId);

      // Cambiar algo más y restaurar `withFinanceSnapId`: conserva pagos, recibos (blob intacto), tasas, fondo y marca.
      const bal0 = (await env.balanceQuery.execute(tripId))!;
      const reg = await env.registerPayment.execute({
        tripId,
        payment: {
          from: bal0.members[1]!.id,
          to: bal0.members[0]!.id,
          amount: { amountMinor: 1000, currency: 'EUR' },
          type: 'partial',
          date: '2027-05-23' as LocalDate,
          method: 'Efectivo',
          notes: 'Extra',
        },
        receipt: null,
      });
      if (!reg.ok) throw new Error(reg.error.code);

      const restoredWithFinance = await env.restore.execute(withFinanceSnapId, { confirmed: true });
      if (!restoredWithFinance.ok) throw new Error(restoredWithFinance.error.code);
      expect(await env.gateway.exportAll()).toEqual(withFinanceExport);
      expect(await memberNets(env, tripId)).toEqual(netsWithFinance);
      // El snapshot `pre-restore` creado al restaurar también incluye las finanzas (3 pagos).
      const undoExtra = await env.restore.execute(restoredWithFinance.value.preRestoreBackupId, {
        confirmed: true,
      });
      if (!undoExtra.ok) throw new Error(undoExtra.error.code);
      expect(await env.paymentsRepo.listByTrip(tripId)).toHaveLength(3);

      // Restaurar el snapshot previo al consumo: M3 revoca localStorage#finance-payments-v1 y vacía tablas.
      const restored = await env.restore.execute(beforeSnapId, { confirmed: true });
      if (!restored.ok) throw new Error(restored.error.code);
      expect(await env.paymentsRepo.listByTrip(tripId)).toHaveLength(0);
      expect(await env.fundsRepo.get(tripId)).toBeNull();
      expect(await env.paymentsLog.find(tripId)).toBeNull();

      // Deshacer con `pre-restore`: recupera pagos, tasas, fondo y marca (el recibo sin blob avisa por D-52).
      const undo = await env.restore.execute(restored.value.preRestoreBackupId, {
        confirmed: true,
      });
      if (!undo.ok) throw new Error(undo.error.code);
      expect(undo.value.warnings.map((w) => w.code)).toContain('ATTACHMENT_DROPPED');
      expect(await env.paymentsRepo.listByTrip(tripId)).toHaveLength(3);
      expect(await env.paymentsLog.find(tripId)).not.toBeNull();
      expect((await env.fundsRepo.get(tripId))?.closed).toBe(true);
    } finally {
      await env.db.delete();
    }
  });

  it('exporta e importa como copia comprobantes adjuntos en partidas de reservas/gastos (D-46)', async () => {
    const env = setup();
    try {
      const tripId = await seeded(env);
      const bal = (await env.balanceQuery.execute(tripId))!;
      const [m1, m2] = bal.members;
      const receiptPng = syntheticFile('image/png', 160);
      const added = await env.createExpense.execute({
        tripId,
        category: 'food',
        title: 'Cena con ticket',
        amount: { amountMinor: 4500, currency: 'EUR' },
        payer: { kind: 'member', memberId: m1!.id },
        participantIds: [m1!.id, m2!.id],
        date: null,
        notes: '',
        receipt: { file: receiptPng, name: 'cena.png' },
      });
      if (!added.ok) throw new Error(added.error.code);

      const noAttachText = await exported(env, DEFAULT);
      const noAttachTrip = tripsIn(noAttachText)[0]!;
      expect(noAttachTrip.v1?.bookings?.items.every((i) => !i.receipt && !i.receiptData)).toBe(
        true,
      );

      const fullText = await exported(env, ALL);
      const fullItem = tripsIn(fullText)[0]!.v1?.bookings?.items.find(
        (i) => i.id === added.value.id,
      );
      expect(fullItem?.receipt).toBeTruthy();
      expect(fullItem?.receiptData).toMatch(/^data:image\/png;base64,/);

      await deleteAll(env);
      await importText(env, fullText, { kind: 'copy' });
      const copyId = (await env.gateway.list())[0]!.id as TripId;
      const copied = (await env.bookingItemsRepo.listByTrip(copyId)).find(
        (i) => i.title === 'Cena con ticket',
      )!;
      expect(copied.receiptName).toBe('cena.png');
      expect(copied.receipt?.fileId).toBeTruthy();
      expect(copied.receipt!.fileId).not.toBe(added.value.receipt!.fileId);
      expect(await blobBytes((await env.files.get(copied.receipt!.fileId))!)).toEqual(
        await blobBytes(receiptPng),
      );
    } finally {
      await env.db.delete();
    }
  });

  it('conserva repartos desiguales (por partes y por importes) tras exportar e importar como copia', async () => {
    const env = setup();
    try {
      const tripId = await seeded(env);
      await consumeBookings(env, tripId);
      const bal = (await env.balanceQuery.execute(tripId))!;
      const [m1, m2] = bal.members;

      const byExact = await env.createExpense.execute({
        tripId,
        category: 'food',
        title: 'Hotel desigual',
        amount: { amountMinor: 10000, currency: 'EUR' },
        payer: { kind: 'member', memberId: m1!.id },
        participantIds: [m1!.id, m2!.id],
        split: {
          kind: 'exact',
          entries: [
            { memberId: m1!.id, amountMinor: 7000 },
            { memberId: m2!.id, amountMinor: 3000 },
          ],
        },
        date: null,
        notes: '',
        receipt: null,
      });
      if (!byExact.ok) throw new Error(byExact.error.code);

      const byShares = await env.createExpense.execute({
        tripId,
        category: 'activities',
        title: 'Entradas 2x1',
        amount: { amountMinor: 9000, currency: 'EUR' },
        payer: { kind: 'member', memberId: m2!.id },
        participantIds: [m1!.id, m2!.id],
        split: {
          kind: 'shares',
          entries: [
            { memberId: m1!.id, shares: 2 },
            { memberId: m2!.id, shares: 1 },
          ],
        },
        date: null,
        notes: '',
        receipt: null,
      });
      if (!byShares.ok) throw new Error(byShares.error.code);

      const netsBefore = await memberNets(env, tripId);
      const text = await exported(env, ALL);
      await deleteAll(env);
      await importText(env, text, { kind: 'copy' });
      const copyId = (await env.gateway.list())[0]!.id as TripId;
      expect(await memberNets(env, copyId)).toEqual(netsBefore);

      const copiedItems = await env.bookingItemsRepo.listByTrip(copyId);
      const copiedExact = copiedItems.find((i) => i.title === 'Hotel desigual')!;
      const copiedShares = copiedItems.find((i) => i.title === 'Entradas 2x1')!;
      expect(copiedExact.split?.kind).toBe('exact');
      expect(copiedShares.split?.kind).toBe('shares');
      if (copiedExact.split?.kind === 'exact') {
        expect(copiedExact.split.entries.every((e) => e.memberId !== m1!.id)).toBe(true);
      }
    } finally {
      await env.db.delete();
    }
  });

  it('conserva ingresos y devoluciones (direction: income) tras exportar e importar como copia', async () => {
    const env = setup();
    try {
      const tripId = await seeded(env);
      await consumeBookings(env, tripId);
      const bal = (await env.balanceQuery.execute(tripId))!;
      const [m1, m2] = bal.members;

      const added = await env.createExpense.execute({
        tripId,
        category: 'lodging',
        direction: 'income',
        title: 'Devolución fianza v6',
        amount: { amountMinor: 4000, currency: 'EUR' },
        payer: { kind: 'member', memberId: m1!.id },
        participantIds: [m1!.id, m2!.id],
        date: null,
        notes: '',
        receipt: null,
      });
      if (!added.ok) throw new Error(added.error.code);

      const netsBefore = await memberNets(env, tripId);
      const balBefore = (await env.balanceQuery.execute(tripId))!;
      expect(balBefore.refundsEur.amountMinor).toBe(4000);

      const text = await exported(env, ALL);
      await deleteAll(env);
      await importText(env, text, { kind: 'copy' });
      const copyId = (await env.gateway.list())[0]!.id as TripId;

      expect(await memberNets(env, copyId)).toEqual(netsBefore);
      const copied = (await env.bookingItemsRepo.listByTrip(copyId)).find(
        (i) => i.title === 'Devolución fianza v6',
      )!;
      expect(copied.direction).toBe('income');
    } finally {
      await env.db.delete();
    }
  });

  it('ADR-024: conserva gastos y tasas personalizadas de nuevas monedas (JPY y GBP) en respaldo v6', async () => {
    const env = setup();
    try {
      const tripId = await seeded(env);
      await consumeBookings(env, tripId);
      const rateRes = await env.setRates.execute({
        tripId,
        rates: { USD: '1.08', COP: '4650', JPY: '170' },
      });
      if (!rateRes.ok) throw new Error(rateRes.error.code);

      const bal0 = (await env.balanceQuery.execute(tripId))!;
      const [m1, m2] = bal0.members;
      // 17.000 JPY (amountMinor: 1_700_000) a 170 JPY/EUR = 100 EUR exactos.
      const added = await env.createExpense.execute({
        tripId,
        category: 'food',
        title: 'Ramen Tokio',
        amount: { amountMinor: 1_700_000, currency: 'JPY' },
        payer: { kind: 'member', memberId: m1!.id },
        participantIds: [m1!.id, m2!.id],
        date: null,
        notes: '',
        receipt: null,
      });
      if (!added.ok) throw new Error(added.error.code);

      const payRes = await env.registerPayment.execute({
        tripId,
        payment: {
          from: m2!.id,
          to: m1!.id,
          // 17 GBP a tasa ref 0.85 GBP/EUR = 20 EUR exactos.
          amount: { amountMinor: 1700, currency: 'GBP' },
          type: 'partial',
          date: '2027-05-25' as LocalDate,
          method: 'Tarjeta',
          notes: 'En libras',
        },
        receipt: null,
      });
      if (!payRes.ok) throw new Error(payRes.error.code);

      const netsBefore = await memberNets(env, tripId);
      expect(netsBefore.reduce((s, x) => s + x.net, 0)).toBe(0);

      const text = await exported(env, ALL);
      await deleteAll(env);
      await importText(env, text, { kind: 'copy' });
      const copyId = (await env.gateway.list())[0]!.id as TripId;

      expect(await memberNets(env, copyId)).toEqual(netsBefore);
      const copyRates = await env.ratesRepo.get(copyId);
      expect(copyRates?.rates.JPY).toBe('170/1');
      const copyBal = (await env.balanceQuery.execute(copyId))!;
      expect(copyBal.table.rates.JPY).toEqual({ numerator: 170n, denominator: 1n });
    } finally {
      await env.db.delete();
    }
  });
});

/**
 * Varias partidas de una parada comparten `sourceKey` («Por destino» da `activity_<parada>` a todas).
 * Se compara siempre con el viaje original: `verifyApplied` parte de lo ya conformado y no vería una
 * partida descartada antes.
 */
describe('Partidas que comparten sourceKey: respaldo, restauración y duplicado', () => {
  useBlobSafeStructuredClone();

  const TITLES = ['Museo', 'Hotel 1', 'Hotel 2', 'Tour'];

  async function agendaStopIds(env: Env, tripId: TripId) {
    const plan = (await env.getPlan.execute(tripId))!;
    return plan.routes.find((r) => r.id === plan.agendaRouteId)!.stops.map((s) => s.id);
  }

  async function sharedKeysTrip(env: Env) {
    const tripId = await seeded(env);
    await consumeBookings(env, tripId);
    const synced = await env.syncRoute.execute({ tripId, addMissing: true });
    if (!synced.ok) throw new Error(synced.error.code);
    const [stopId] = await agendaStopIds(env, tripId);
    const payer = (await env.balanceQuery.execute(tripId))!.members[0]!.id;
    for (const [i, title] of TITLES.entries()) {
      const lodging = title.startsWith('Hotel');
      const saved = await env.saveBooking.execute({
        tripId,
        itemId: null,
        item: {
          category: lodging ? 'lodging' : 'activities',
          title,
          status: 'paid',
          cost: { amountMinor: 1000 * (i + 1) + 1, currency: 'EUR' },
          payer: { kind: 'member', memberId: payer },
          participants: { mode: 'auto', ids: [] },
          startDate: null,
          endDate: null,
          location: '',
          code: '',
          url: '',
          notes: '',
          sourceKey: lodging ? lodgingKey(stopId!) : activityKey(stopId!),
          routeStopRef: stopId!,
        },
      });
      if (!saved.ok) throw new Error(saved.error.code);
    }
    return tripId;
  }

  /** Lo que no puede cambiar al copiar o restaurar; `added` es lo que la sincronización añadiría. */
  async function state(env: Env, tripId: TripId) {
    const items = await env.bookingItemsRepo.listByTrip(tripId);
    const balance = (await env.balanceQuery.execute(tripId))!;
    const synced = await env.syncRoute.execute({ tripId, addMissing: true });
    if (!synced.ok) throw new Error(synced.error.code);
    return {
      titles: items.map((i) => i.title).sort(),
      totals: balance.totals,
      nets: await memberNets(env, tripId),
      added: synced.value.added,
      afterSync: (await env.bookingItemsRepo.listByTrip(tripId)).length,
    };
  }

  async function expectSharedKeys(env: Env, tripId: TripId) {
    const [stopId] = await agendaStopIds(env, tripId);
    const items = await env.bookingItemsRepo.listByTrip(tripId);
    const keyOf = (title: string) => items.find((i) => i.title === title)?.sourceKey;
    expect(TITLES.map(keyOf)).toEqual([
      activityKey(stopId!),
      lodgingKey(stopId!),
      lodgingKey(stopId!),
      activityKey(stopId!),
    ]);
  }

  async function withEnv(run: (env: Env) => Promise<void>) {
    const env = setup();
    try {
      await run(env);
    } finally {
      await env.db.delete();
    }
  }

  it('exportar → borrar → importar conserva todas las partidas, el total de gastos y los netos', () =>
    withEnv(async (env) => {
      const tripId = await sharedKeysTrip(env);
      const before = await state(env, tripId);
      expect(before.titles).toEqual(expect.arrayContaining(TITLES));
      expect(before.added).toBe(0);

      const text = await exported(env, ALL);
      await deleteAll(env);
      const { applied } = await importText(env, text);
      expect(applied.warnings.map((w) => w.code)).not.toContain('INVALID_RECORD_SKIPPED');

      const copyId = (await env.gateway.list())[0]!.id as TripId;
      expect(copyId).not.toBe(tripId);
      expect(await state(env, copyId)).toEqual(before);
      await expectSharedKeys(env, copyId);
    }));

  it('restaurar un respaldo local, y deshacerlo con su copia pre-restore, no pierde partidas', () =>
    withEnv(async (env) => {
      const tripId = await sharedKeysTrip(env);
      const before = await state(env, tripId);
      const backupId = await env.snapshot('manual');

      const restored = await env.restore.execute(backupId, { confirmed: true });
      if (!restored.ok) throw new Error(restored.error.code);
      expect(restored.value.warnings.map((w) => w.code)).not.toContain('INVALID_RECORD_SKIPPED');
      expect(await state(env, tripId)).toEqual(before);

      await deleteAll(env);
      const undone = await env.restore.execute(restored.value.preRestoreBackupId, {
        confirmed: true,
      });
      if (!undone.ok) throw new Error(undone.error.code);
      expect(await state(env, tripId)).toEqual(before);
      await expectSharedKeys(env, tripId);
    }));

  it('DuplicateTrip copia todas las partidas que comparten sourceKey', () =>
    withEnv(async (env) => {
      const tripId = await sharedKeysTrip(env);
      const before = await state(env, tripId);
      const copy = await env.duplicate.execute(tripId);
      if (!copy.ok) throw new Error(copy.error.code);
      expect((await state(env, copy.value.id)).titles).toEqual(before.titles);
      expect((await state(env, copy.value.id)).totals).toEqual(before.totals);
      await expectSharedKeys(env, copy.value.id);
    }));
});
