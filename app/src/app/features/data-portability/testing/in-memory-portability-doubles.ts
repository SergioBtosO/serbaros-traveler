import { LocalDataEraser } from '@/shared/kernel/application/local-data-eraser';
import { BackupStore, type BackupSummary, type StoredBackup } from '../application/backup-store';
import { FileExporter } from '../application/file-exporter';
import { Hasher } from '../application/hasher';
import { LegacyNoticeState } from '../application/legacy-notice-state';
import { LEGACY_ERASABLE_KEYS, LegacyStorageEraser } from '../application/legacy-storage-eraser';
import {
  LEGACY_KEY_ORDER,
  LegacyStorageReader,
  type LegacyKey,
  type LegacyStorageSnapshot,
} from '../application/legacy-storage-reader';
import { MigrationLog, type MigrationRecord } from '../application/migration-log';
import { PayloadConsumptionMarks } from '../application/payload-consumption-marks';
import { PendingTripPayloadStore } from '../application/pending-trip-payload-store';
import { ProfileGateway } from '../application/profile-gateway';
import {
  TripDataGateway,
  type ConformedTrips,
  type ExportAllOptions,
  type ExportedActivity,
  type TripChanges,
} from '../application/trip-data-gateway';
import { traceId, type ExistingTripSummary } from '../domain/import-plan';
import type { PendingTripPayload } from '../domain/pending-trip-payload';
import { omitKey, type PortableProfile, type PortableTrip } from '../domain/portable-trip';

const clone = <T>(v: T): T => structuredClone(v);

/** Doble de `TripDataGateway`: guarda el modelo portable tal cual. `failNextApply` simula un fallo. */
export class InMemoryTripDataGateway extends TripDataGateway {
  readonly trips = new Map<string, PortableTrip>();
  applyCalls = 0;
  failNextApply = false;
  /** Error concreto que lanza el siguiente `apply` (p. ej. de cuota, m8). */
  nextApplyError: unknown = null;
  /** Donde se guardan los `MigrationRecord` que llegan con `apply` (misma «transacción»). */
  migrationLog: InMemoryMigrationLog | null = null;

  async list(): Promise<readonly ExistingTripSummary[]> {
    return [...this.trips.values()].map((t) => ({
      id: t.id,
      legacyId: traceId(t),
      title: t.tripMeta.title,
    }));
  }

  /** Historial pedido en cada `exportAll` (`complete` si no se indica). */
  readonly exportedActivity: ExportedActivity[] = [];

  async exportAll(options: ExportAllOptions = {}): Promise<readonly PortableTrip[]> {
    this.exportedActivity.push(options.activity ?? 'complete');
    const all = [...this.trips.values()];
    if (!options.tripIds) return clone(all);
    const idFilter = new Set(options.tripIds);
    return clone(all.filter((t) => idFilter.has(t.id)));
  }

  /** Por defecto, identidad. `conformWith` simula los ajustes del adaptador real. */
  conformWith: ((trips: readonly PortableTrip[]) => ConformedTrips) | null = null;
  async conform(trips: readonly PortableTrip[]): Promise<ConformedTrips> {
    return this.conformWith ? this.conformWith(trips) : { trips: clone(trips), warnings: [] };
  }

  /** Donde se escribe el perfil que llega con `apply` (misma «transacción»). */
  profiles: InMemoryProfileGateway | null = null;

  async apply(changes: TripChanges): Promise<void> {
    this.applyCalls++;
    if (this.nextApplyError) {
      const error = this.nextApplyError;
      this.nextApplyError = null;
      throw error;
    }
    if (this.failNextApply) {
      this.failNextApply = false;
      throw new Error('fallo simulado');
    }
    if (changes.replaceAll) {
      this.trips.clear();
    } else {
      for (const id of changes.delete) this.trips.delete(id);
    }
    for (const trip of changes.put) this.trips.set(trip.id, clone(trip));
    if (this.migrationLog && changes.revokeMigrations?.length) {
      const revoke = new Set(changes.revokeMigrations);
      const kept = this.migrationLog.records.filter((r) => !revoke.has(r.id));
      this.migrationLog.records.splice(0, this.migrationLog.records.length, ...kept);
    }
    if (changes.restoreProfile && this.profiles) {
      this.profiles.profile = clone(changes.restoreProfile);
    }
  }
}

export class InMemoryProfileGateway extends ProfileGateway {
  constructor(public profile: PortableProfile | null = null) {
    super();
  }
  async current(): Promise<PortableProfile | null> {
    return this.profile ? clone(this.profile) : null;
  }
}

export class InMemoryBackupStore extends BackupStore {
  readonly backups: StoredBackup[] = [];
  failNextSave = false;
  async save(backup: StoredBackup): Promise<void> {
    if (this.failNextSave) {
      this.failNextSave = false;
      throw new Error('cuota llena');
    }
    this.backups.push(clone(backup));
  }
  async delete(id: string): Promise<void> {
    const i = this.backups.findIndex((b) => b.id === id);
    if (i >= 0) this.backups.splice(i, 1);
  }
  async get(id: string): Promise<StoredBackup | null> {
    return clone(this.backups.find((b) => b.id === id) ?? null);
  }
  async list(): Promise<readonly BackupSummary[]> {
    return [...this.backups]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((backup) => omitKey(backup, 'payload'));
  }
}

export class InMemoryMigrationLog extends MigrationLog {
  readonly records: MigrationRecord[] = [];
  async find(sourceKey: string, checksum: string): Promise<MigrationRecord | null> {
    return this.records.find((r) => r.sourceKey === sourceKey && r.checksum === checksum) ?? null;
  }
  async latest(): Promise<MigrationRecord | null> {
    return this.records.at(-1) ?? null;
  }
  async list(): Promise<readonly MigrationRecord[]> {
    return clone(this.records);
  }
}

/** `localStorage` simulado de solo lectura, con contador de lecturas. */
export class InMemoryLegacyStorageReader extends LegacyStorageReader {
  reads = 0;
  constructor(public values: Partial<Record<LegacyKey, string>> = {}) {
    super();
  }
  async read(): Promise<LegacyStorageSnapshot> {
    this.reads++;
    return Object.fromEntries(
      LEGACY_KEY_ORDER.map((k) => [k, this.values[k] ?? null]),
    ) as LegacyStorageSnapshot;
  }
}

export class RecordingFileExporter extends FileExporter {
  readonly files: { fileName: string; mimeType: string; content: string }[] = [];
  async save(fileName: string, mimeType: string, content: string): Promise<void> {
    this.files.push({ fileName, mimeType, content });
  }
}

/** SHA-256 real con Web Crypto (disponible en Node y en jsdom). */
export class TestHasher extends Hasher {
  async sha256(text: string): Promise<string> {
    const digest = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
  }
}

/** Estado del aviso legacy en memoria (D-30, D-37). */
export class InMemoryLegacyNoticeState extends LegacyNoticeState {
  dismissedAt: string | null = null;
  exportedAt: string | null = null;
  async isDismissed(): Promise<boolean> {
    return this.dismissedAt !== null;
  }
  async dismiss(at: string): Promise<void> {
    this.dismissedAt = at;
  }
  async hasExported(): Promise<boolean> {
    return this.exportedAt !== null;
  }
  async markExported(at: string): Promise<void> {
    this.exportedAt = at;
  }
}

/** Borrado simulado de claves legacy de viajes y mapas sobre el lector en memoria (D-37). */
export class InMemoryLegacyStorageEraser extends LegacyStorageEraser {
  calls = 0;
  constructor(private readonly reader: InMemoryLegacyStorageReader) {
    super();
  }
  async eraseTripKeys(): Promise<readonly LegacyKey[]> {
    this.calls++;
    const removed: LegacyKey[] = [];
    for (const key of LEGACY_ERASABLE_KEYS) {
      if (this.reader.values[key] !== undefined) {
        removed.push(key);
        delete this.reader.values[key];
      }
    }
    return removed;
  }
}

/** Borrado total simulado: vacía los dobles que se le pasan (D-26). */
export class InMemoryLocalDataEraser extends LocalDataEraser {
  calls = 0;
  constructor(private readonly onErase: () => void = () => undefined) {
    super();
  }
  async eraseAll(): Promise<void> {
    this.calls++;
    this.onErase();
  }
}

/** Payloads pendientes en memoria, por `tripId`. */
export class InMemoryPendingTripPayloadStore extends PendingTripPayloadStore {
  constructor(readonly rows = new Map<string, PendingTripPayload>()) {
    super();
  }
  async get(tripId: string) {
    return this.rows.get(tripId) ?? null;
  }
  async list() {
    return [...this.rows.values()];
  }
  async put(payload: PendingTripPayload) {
    if (this.rows.has(payload.tripId)) throw new Error('El viaje ya tiene payload pendiente');
    this.rows.set(payload.tripId, payload);
  }
}

/** Marcas de consumo fijas por viaje (puertas de reservas y registros de agenda). */
export class FixedConsumptionMarks extends PayloadConsumptionMarks {
  constructor(
    readonly gates = new Set<string>(),
    readonly agendas = new Set<string>(),
  ) {
    super();
  }
  async hasBookingGate(tripId: string) {
    return this.gates.has(tripId);
  }
  async agendaConsumed(tripId: string) {
    return this.agendas.has(tripId);
  }
}
