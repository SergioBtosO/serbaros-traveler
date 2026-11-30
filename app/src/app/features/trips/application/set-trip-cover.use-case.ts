import type { Clock } from '@/shared/kernel/application/clock';
import type { FileStorage } from '@/shared/kernel/application/file-storage';
import { fileStorageError } from '@/shared/kernel/application/file-storage-errors';
import type { IdGenerator } from '@/shared/kernel/application/id-generator';
import type { ImageCompressor } from '@/shared/kernel/application/image-compressor';
import type { TransactionRunner } from '@/shared/kernel/application/transaction-runner';
import type { DomainError } from '@/shared/kernel/domain/domain-error';
import { touch } from '@/shared/kernel/domain/entity-metadata';
import type { FileRef } from '@/shared/kernel/domain/file-ref';
import type { FileId, TripId } from '@/shared/kernel/domain/ids';
import { err, ok, type Result } from '@/shared/kernel/domain/result';
import { updateTripDefinition, type Trip } from '../domain/trip';
import { toDefinitionInput } from '../domain/trip-definition';
import { writeError } from './save-guard';
import { TRIP_ERRORS } from './trip-errors';
import type { TripRepository } from './trip-repository';

/** Traduce un fallo de compresión o de almacenamiento al error que ve el usuario (ADR-017). */
function coverError(cause: unknown): DomainError {
  return fileStorageError(cause, 'cover') ?? writeError(cause);
}

/** Lleva un error de dominio fuera de la transacción, para que se deshaga lo escrito. */
class Rollback extends Error {
  constructor(readonly error: DomainError) {
    super(error.code);
  }
}

export interface SetTripCoverInput {
  readonly tripId: TripId;
  /** Versión que tenía el viaje al abrir el formulario (O2). */
  readonly expectedVersion: number;
  /** JPEG ya preparado con `prepare`, o `null` para quitar la portada. */
  readonly cover: Blob | null;
}

/**
 * Comando SetTripCover (RN-07, ADR-017): pone, cambia o quita la portada del viaje.
 * - `prepare` comprime a JPEG 1280×800 (formato legacy) **antes** de la transacción, al elegir la
 *   imagen, como hacía el legacy; así el formulario enseña la vista previa y los errores enseguida.
 * - `execute` guarda en una transacción el binario nuevo, el `FileRef` del viaje y el borrado del
 *   anterior: si algo falla, no queda nada a medias. Nunca se borra nada por falta de cuota (D1c-1).
 * - La portada anterior no se borra si otro viaje la sigue usando. `DuplicateTrip` ya copia el binario,
 *   pero un duplicado hecho antes de TV1-034 o importado podría compartir el `FileRef`.
 */
export class SetTripCover {
  constructor(
    private readonly trips: TripRepository,
    private readonly files: FileStorage,
    private readonly compressor: ImageCompressor,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
    private readonly tx: TransactionRunner,
  ) {}

  async prepare(image: Blob): Promise<Result<Blob, DomainError>> {
    try {
      return ok(await this.compressor.compress(image, 'cover'));
    } catch (cause) {
      return err(coverError(cause));
    }
  }

  async execute(input: SetTripCoverInput): Promise<Result<Trip, DomainError>> {
    try {
      return ok(await this.tx.run(() => this.apply(input)));
    } catch (cause) {
      if (cause instanceof Rollback) return err(cause.error);
      return err(coverError(cause));
    }
  }

  private async apply(input: SetTripCoverInput): Promise<Trip> {
    let current: Trip | null;
    try {
      current = await this.trips.get(input.tripId);
    } catch (cause) {
      throw new Rollback(TRIP_ERRORS.unavailable(cause));
    }
    if (!current) throw new Rollback(TRIP_ERRORS.notFound());
    if (current.meta.version !== input.expectedVersion) throw new Rollback(TRIP_ERRORS.conflict());

    const previous = current.definition.cover;
    let cover: FileRef | null = null;
    if (input.cover) {
      cover = await this.files.put({
        fileId: this.ids.next() as FileId,
        tripId: current.id,
        mimeType: 'image/jpeg',
        blob: input.cover,
      });
    }
    const updated = updateTripDefinition(current, {
      ...toDefinitionInput(current.definition),
      cover,
    });
    if (!updated.ok) throw new Rollback(updated.error);
    const trip: Trip = { ...updated.value.trip, meta: touch(current.meta, this.clock.now()) };
    await this.trips.save(trip);
    if (previous && !(await this.usedElsewhere(previous.fileId, current.id))) {
      await this.files.delete(previous.fileId);
    }
    return trip;
  }

  private async usedElsewhere(fileId: FileId, tripId: TripId): Promise<boolean> {
    const all = await this.trips.list();
    return all.some((trip) => trip.id !== tripId && trip.definition.cover?.fileId === fileId);
  }
}

/**
 * Consulta: el binario de la portada, o `null` si no tiene o ya no está (respaldo sin adjuntos, D-27).
 * La usan el formulario, la cabecera del espacio del viaje y las tarjetas de Mis viajes (RN-07).
 */
export class GetTripCoverQuery {
  constructor(
    private readonly files: FileStorage,
    private readonly trips: TripRepository,
  ) {}

  async execute(trip: Trip): Promise<Blob | null> {
    const cover = trip.definition.cover;
    if (!cover) return null;
    try {
      return await this.files.get(cover.fileId);
    } catch {
      return null;
    }
  }

  /** Por id, para quien solo conoce el viaje por su proyección (las tarjetas de reporting). */
  async byId(tripId: TripId): Promise<Blob | null> {
    try {
      const trip = await this.trips.get(tripId);
      return trip ? await this.execute(trip) : null;
    } catch {
      return null;
    }
  }
}
