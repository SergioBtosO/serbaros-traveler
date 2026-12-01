import type { Clock } from '@/shared/kernel/application/clock';
import type { FileStorage } from '@/shared/kernel/application/file-storage';
import type { IdGenerator } from '@/shared/kernel/application/id-generator';
import type { TransactionRunner } from '@/shared/kernel/application/transaction-runner';
import type { DomainError } from '@/shared/kernel/domain/domain-error';
import { newMetadata } from '@/shared/kernel/domain/entity-metadata';
import type { FileRef } from '@/shared/kernel/domain/file-ref';
import type { FileId, MemberId, TripId } from '@/shared/kernel/domain/ids';
import { err, ok, type Result } from '@/shared/kernel/domain/result';
import { copyTrip, type Trip } from '../domain/trip';
import type { LegacyPayloadCopier } from './legacy-payload-copier';
import { writeError } from './save-guard';
import type { TripDependents } from './trip-dependents';
import { TRIP_ERRORS } from './trip-errors';
import type { TripRepository } from './trip-repository';

/** Sufijo del título de la copia, como el legacy (`data-trip-dup`). */
export const COPY_SUFFIX = ' (Copia)';

/** Error interno para deshacer la transacción si el dominio rechaza la copia. */
class CopyRejected extends Error {
  constructor(readonly error: DomainError) {
    super(error.code);
  }
}

/**
 * Comando DuplicateTrip: copia completa del viaje y de su plan (paridad con el legacy, que copia todo
 * con JSON). A diferencia del legacy, todos los IDs son nuevos (ADR-019, C7): integrantes, orígenes,
 * grupos, rutas y paradas. Viaje y plan se escriben en una sola transacción.
 * La portada también se copia como binario nuevo (otro `fileId`, con el `tripId` de la copia): si la
 * copia compartiera el `FileRef`, borrar el original (cascada por `tripId`) la dejaría sin portada
 * (QA de TV1-034). Si el binario ya no está (respaldo sin adjuntos, D-27), la copia queda sin portada.
 * El payload legacy pendiente (B1) también se copia, con los ids de la copia y sin lo ya consumido
 * (`LegacyPayloadCopier`, deuda de S05): así el duplicado de un viaje importado no pierde la agenda sin
 * consumir ni los pagos, el fondo y los subgrupos que consumirá finance.
 */
export class DuplicateTrip {
  constructor(
    private readonly trips: TripRepository,
    private readonly dependents: TripDependents,
    private readonly tx: TransactionRunner,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
    private readonly files: FileStorage,
    private readonly payloads: LegacyPayloadCopier,
  ) {}

  async execute(tripId: TripId): Promise<Result<Trip, DomainError>> {
    const at = this.clock.now();
    const newId = this.ids.next() as TripId;
    try {
      const copy = await this.tx.run(async () => {
        const original = await this.trips.get(tripId);
        if (!original) return null;
        const memberIdMap = new Map<MemberId, MemberId>(
          original.members.map((m) => [m.id, this.ids.next() as MemberId]),
        );
        const stopIdMap = await this.dependents.copy(tripId, newId, at, memberIdMap);
        const copied = copyTrip(original, {
          id: newId,
          title: `${original.definition.title || 'Viaje'}${COPY_SUFFIX}`,
          meta: newMetadata(at),
          newId: () => this.ids.next(),
          stopIdMap,
          memberIdMap,
        });
        if (!copied.ok) throw new CopyRejected(copied.error);
        const cover = await this.copyCover(original.definition.cover, newId);
        const trip: Trip = { ...copied.value, definition: { ...copied.value.definition, cover } };
        await this.payloads.copy(tripId, newId, copyIdMap(original, trip, stopIdMap));
        await this.trips.save(trip);
        return trip;
      });
      return copy ? ok(copy) : err(TRIP_ERRORS.notFound());
    } catch (cause) {
      if (cause instanceof CopyRejected) return err(cause.error);
      return err(writeError(cause));
    }
  }

  private async copyCover(cover: FileRef | null, tripId: TripId): Promise<FileRef | null> {
    if (!cover) return null;
    const blob = await this.files.get(cover.fileId);
    if (!blob) return null;
    return this.files.put({
      fileId: this.ids.next() as FileId,
      tripId,
      mimeType: cover.mimeType,
      blob,
    });
  }
}

/** Mapa id original → id de la copia de todo lo que `copyTrip` y el plan renuevan (C7). */
function copyIdMap(
  original: Trip,
  copy: Trip,
  stops: ReadonlyMap<string, string>,
): ReadonlyMap<string, string> {
  const ids = new Map<string, string>([[original.id, copy.id], ...stops]);
  const pair = (from: readonly { id: string }[], to: readonly { id: string }[]) =>
    from.forEach((item, i) => {
      const next = to[i];
      if (next) ids.set(item.id, next.id);
    });
  pair(original.members, copy.members);
  pair(original.origins, copy.origins);
  pair(original.groups, copy.groups);
  return ids;
}
