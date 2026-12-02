import Dexie, { type DexieOptions, type Table } from 'dexie';
import { ActivityDbTables, type ActivityRecord } from './activity-tables';
import { AgendaDbTables, type AgendaEntryRecord, type ExperienceRecord } from './agenda-tables';
import {
  BookingsDbTables,
  type BookingGateRecord,
  type BookingItemRecord,
} from './bookings-tables';
import type { LocalStoreEvent } from '@/shared/kernel/application/local-store-status';
import {
  DataPortabilityDbTables,
  type BackupRecord,
  type LegacyPayloadRecord,
  type MetaRecord,
  type MigrationRecord,
} from './data-portability-tables';
import {
  FinanceDbTables,
  type CommonFundRecord,
  type PaymentRecord,
  type TripExchangeRatesRecord,
} from './finance-tables';
import { FilesDbTables, type FileRecord } from './files-tables';
import { PlanningDbTables, type GeocodeCacheRecord, type TripPlanRecord } from './planning-tables';
import { ProfileDbTables, type ProfileRecord } from './profile-tables';
import { TripsDbTables, type TripRecord } from './trips-tables';

export type {
  ActivityRecord,
  AgendaEntryRecord,
  BackupRecord,
  BookingGateRecord,
  BookingItemRecord,
  CommonFundRecord,
  ExperienceRecord,
  FileRecord,
  GeocodeCacheRecord,
  LegacyPayloadRecord,
  MetaRecord,
  MigrationRecord,
  PaymentRecord,
  ProfileRecord,
  TripExchangeRatesRecord,
  TripPlanRecord,
  TripRecord,
};

/** Nombre de la base IndexedDB de Traveler V1 (ADR-009). */
export const TRAVELER_DB_NAME = 'serbaros-traveler';

/**
 * Esquema Dexie de Traveler V1 (ADR-009, DR-13). Es el único sitio donde se declaran tablas e
 * índices. Cada feature accede solo a sus tablas mediante su interfaz `*DbTables` (m11, DR-13c).
 *
 * Versiones (nunca se edita una ya publicada; se añade otra con su `upgrade` y su test):
 * - v1 (S02): `profile`.
 * - v2 (S03, TV1-021): `trips` y `tripPlans` (trips/planning), `backups`, `migrations` y `legacyPayloads`
 *   (data-portability, TV1-022/024). Solo añade tablas: no transforma datos de v1.
 * - v3 (S03, D-30): `meta` (estado local clave → valor: aviso de datos legacy cerrado). Solo añade tabla.
 * - v4 (S04, cierre, RN-10): `activity` (bitácora del viaje). Solo añade tabla.
 * - v5 (S05, arranque): `bookingGates` y `bookingItems` (bookings, TV1-031/032), `agendaEntries` y
 *   `experiences` (agenda, TV1-033) y `files` (adjuntos, ADR-017, TV1-034). Solo añade tablas: el
 *   payload legacy de reservas y agenda sigue en `legacyPayloads` hasta que cada feature lo consuma (B1).
 * - v6 (S06, arranque): `payments` (pagos totales y parciales, RN-60), `commonFunds` (fondo común con sus
 *   aportes dentro, agregado, D-04/D-15/D-51) y `tripExchangeRates` (tasas propias del viaje, D-48).
 *   Solo añade tablas. Los gastos siguen en `bookingItems` (C3); los subgrupos ya son `Trip.groups`; la
 *   liquidación es un cálculo y no se guarda; los recibos van a `files` (ADR-017). Pagos, fondo y
 *   subgrupos del legacy siguen en `legacyPayloads` hasta que finance los consuma (B1).
 * - v7 (S07, TV1-038b, ADR-015): `geocodeCache` (caché persistente de 30 días de Nominatim, clave
 *   `queryKey` e índice `expiresAt` para purga). Solo añade tabla: no transforma datos de v6.
 *
 * Entre pestañas (O4): si otra pestaña abre una versión más nueva, esta cierra su conexión para no
 * bloquear la actualización y avisa con `outdated`. Si es esta la que actualiza y otra con la versión
 * anterior no se cierra, avisa con `blocked`.
 */
export class TravelerDb
  extends Dexie
  implements
    ProfileDbTables,
    TripsDbTables,
    PlanningDbTables,
    DataPortabilityDbTables,
    ActivityDbTables,
    BookingsDbTables,
    AgendaDbTables,
    FilesDbTables,
    FinanceDbTables
{
  // `declare`: Dexie crea las tablas en el constructor; un campo inicializado las pisaría.
  declare readonly profile: Table<ProfileRecord, 'current'>;
  declare readonly trips: Table<TripRecord, string>;
  declare readonly tripPlans: Table<TripPlanRecord, string>;
  declare readonly geocodeCache: Table<GeocodeCacheRecord, string>;
  declare readonly backups: Table<BackupRecord, string>;
  declare readonly migrations: Table<MigrationRecord, string>;
  declare readonly legacyPayloads: Table<LegacyPayloadRecord, string>;
  declare readonly meta: Table<MetaRecord, string>;
  declare readonly activity: Table<ActivityRecord, string>;
  declare readonly bookingGates: Table<BookingGateRecord, string>;
  declare readonly bookingItems: Table<BookingItemRecord, string>;
  declare readonly agendaEntries: Table<AgendaEntryRecord, string>;
  declare readonly experiences: Table<ExperienceRecord, [string, string]>;
  declare readonly files: Table<FileRecord, string>;
  declare readonly payments: Table<PaymentRecord, string>;
  declare readonly commonFunds: Table<CommonFundRecord, string>;
  declare readonly tripExchangeRates: Table<TripExchangeRatesRecord, string>;

  private readonly lifecycleListeners = new Set<(event: LocalStoreEvent) => void>();

  /** `options` permite inyectar `fake-indexeddb` en los tests de contrato sin tocar el global. */
  constructor(name: string = TRAVELER_DB_NAME, options?: DexieOptions) {
    super(name, options);
    this.version(1).stores({ profile: 'key' });
    this.version(2).stores({
      trips: 'id, updatedAt, legacyId',
      tripPlans: 'tripId',
      backups: 'id, createdAt, reason',
      migrations: 'id, [sourceKey+checksum], appliedAt',
      legacyPayloads: 'tripId',
    });
    this.version(3).stores({ meta: 'key' });
    this.version(4).stores({ activity: 'id, tripId, [tripId+at]' });
    this.version(5).stores({
      bookingGates: 'tripId',
      bookingItems: 'id, tripId, [tripId+sourceKey]',
      agendaEntries: 'id, tripId, [tripId+date]',
      experiences: '[tripId+itemKey], tripId',
      files: 'id, tripId',
    });
    this.version(6).stores({
      payments: 'id, tripId',
      commonFunds: 'tripId',
      tripExchangeRates: 'tripId',
    });
    this.version(7).stores({
      geocodeCache: 'queryKey, expiresAt',
    });

    this.on('versionchange', () => {
      // Sin `disableAutoOpen: false`: una consulta posterior no debe reabrir con el esquema viejo.
      this.close();
      this.emit('outdated');
      return false; // sustituye el comportamiento por defecto de Dexie
    });
    this.on('blocked', () => this.emit('blocked'));
  }

  /** Avisos de ciclo de vida entre pestañas. Lo consume DexieLocalStoreStatus. */
  onLifecycle(listener: (event: LocalStoreEvent) => void): () => void {
    this.lifecycleListeners.add(listener);
    return () => this.lifecycleListeners.delete(listener);
  }

  private emit(event: LocalStoreEvent): void {
    for (const listener of this.lifecycleListeners) listener(event);
  }
}
