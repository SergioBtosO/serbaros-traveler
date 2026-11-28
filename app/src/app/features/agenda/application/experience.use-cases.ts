import type { Clock } from '@/shared/kernel/application/clock';
import type { FileStorage } from '@/shared/kernel/application/file-storage';
import type { IdGenerator } from '@/shared/kernel/application/id-generator';
import type { ImageCompressor } from '@/shared/kernel/application/image-compressor';
import type { TransactionRunner } from '@/shared/kernel/application/transaction-runner';
import { domainError, type DomainError } from '@/shared/kernel/domain/domain-error';
import { newMetadata, touch } from '@/shared/kernel/domain/entity-metadata';
import { FILE_MIME_TYPES, type FileMimeType } from '@/shared/kernel/domain/file-ref';
import type { FileId, TripId } from '@/shared/kernel/domain/ids';
import { err, ok, type Result } from '@/shared/kernel/domain/result';
import {
  emptyExperience,
  isBlankExperience,
  reviseExperience,
  withPhoto,
  type Experience,
  type ExperiencePatch,
} from '../domain/experience';
import type { ScheduleItemKey } from '../domain/schedule-item-key';
import { persistenceError } from './agenda-errors';
import type { ExperienceRepository } from './agenda-repositories';

/** Tope de la foto antes de recomprimir (D-27: portadas y fotos ≤ 15 MB). */
export const PHOTO_MAX_BYTES = 15 * 1024 * 1024;
/** Tipos de imagen que se aceptan para la foto de una experiencia (ADR-017). */
export const PHOTO_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;

export const PHOTO_TYPE_NOT_ALLOWED = domainError(
  'PHOTO_TYPE_NOT_ALLOWED',
  'La foto debe ser JPEG, PNG o WebP',
);
export const PHOTO_TOO_LARGE = domainError('PHOTO_TOO_LARGE', 'La foto supera los 15 MB');
export const PHOTO_NOT_STORED = domainError(
  'PHOTO_NOT_STORED',
  'No se pudo guardar la foto en el dispositivo',
);

/** Guarda la experiencia; si se queda sin nada (ni hecho, ni nota, ni reseña, ni foto), la borra. */
async function store(
  repository: ExperienceRepository,
  previous: Experience | null,
  next: Experience,
  clock: Clock,
): Promise<Experience> {
  if (isBlankExperience(next)) {
    await repository.delete(next.tripId, next.itemKey);
    return next;
  }
  const saved = { ...next, meta: previous ? touch(previous.meta, clock.now()) : next.meta };
  await repository.save(saved);
  return saved;
}

export interface UpdateExperienceCommand {
  readonly tripId: TripId;
  readonly itemKey: ScheduleItemKey;
  readonly patch: ExperiencePatch;
}

/** Caso de uso UpdateExperience (M10, RN-49): marcar como hecho, nota de 1 a 5 y reseña. */
export class UpdateExperience {
  constructor(
    private readonly experiences: ExperienceRepository,
    private readonly clock: Clock,
  ) {}

  async execute(command: UpdateExperienceCommand): Promise<Result<Experience, DomainError>> {
    const current = await this.experiences.get(command.tripId, command.itemKey);
    const base =
      current ?? emptyExperience(command.tripId, command.itemKey, newMetadata(this.clock.now()));
    const revised = reviseExperience(base, command.patch);
    if (!revised.ok) return revised;
    try {
      return ok(await store(this.experiences, current, revised.value, this.clock));
    } catch (error) {
      return err(persistenceError(error));
    }
  }
}

export interface SetExperiencePhotoCommand {
  readonly tripId: TripId;
  readonly itemKey: ScheduleItemKey;
  readonly image: Blob;
}

/**
 * Caso de uso SetExperiencePhoto (M10, RN-50): valida tipo y tamaño (≤ 15 MB, D-27), comprime a
 * 960 px y JPEG 0,72 **antes** de abrir la transacción (hexagonal §7) y guarda el binario en
 * `FileStorage` (ADR-017). Si había otra foto, la borra. Si no cabe, error visible, sin borrar nada más.
 */
export class SetExperiencePhoto {
  constructor(
    private readonly experiences: ExperienceRepository,
    private readonly files: FileStorage,
    private readonly compressor: ImageCompressor,
    private readonly ids: IdGenerator,
    private readonly tx: TransactionRunner,
    private readonly clock: Clock,
  ) {}

  async execute(command: SetExperiencePhotoCommand): Promise<Result<Experience, DomainError>> {
    const { image } = command;
    if (!(PHOTO_MIME_TYPES as readonly string[]).includes(image.type)) {
      return err(PHOTO_TYPE_NOT_ALLOWED);
    }
    if (image.size > PHOTO_MAX_BYTES) return err(PHOTO_TOO_LARGE);
    let compressed: Blob;
    try {
      compressed = await this.compressor.compress(image, 'photo');
    } catch {
      return err(PHOTO_NOT_STORED);
    }
    const mimeType: FileMimeType = (FILE_MIME_TYPES as readonly string[]).includes(compressed.type)
      ? (compressed.type as FileMimeType)
      : 'image/jpeg';
    const fileId = this.ids.next() as FileId;
    let stage: 'file' | 'record' = 'file';
    try {
      return ok(
        await this.tx.run(async () => {
          const current = await this.experiences.get(command.tripId, command.itemKey);
          const photo = await this.files.put({
            fileId,
            tripId: command.tripId,
            mimeType,
            blob: compressed,
          });
          stage = 'record';
          if (current?.photo) await this.files.delete(current.photo.fileId);
          const base =
            current ??
            emptyExperience(command.tripId, command.itemKey, newMetadata(this.clock.now()));
          return store(this.experiences, current, withPhoto(base, photo), this.clock);
        }),
      );
    } catch (error) {
      return err(stage === 'file' ? PHOTO_NOT_STORED : persistenceError(error));
    }
  }
}

/** Caso de uso RemoveExperiencePhoto: quita la foto y borra su binario. */
export class RemoveExperiencePhoto {
  constructor(
    private readonly experiences: ExperienceRepository,
    private readonly files: FileStorage,
    private readonly tx: TransactionRunner,
    private readonly clock: Clock,
  ) {}

  async execute(tripId: TripId, itemKey: ScheduleItemKey): Promise<Result<void, DomainError>> {
    try {
      await this.tx.run(async () => {
        const current = await this.experiences.get(tripId, itemKey);
        if (!current?.photo) return;
        await this.files.delete(current.photo.fileId);
        await store(this.experiences, current, withPhoto(current, null), this.clock);
      });
      return ok(undefined);
    } catch (error) {
      return err(persistenceError(error));
    }
  }
}

/** Consulta GetExperiencePhoto: el binario de la foto, para el lightbox (M11). */
export class GetExperiencePhoto {
  constructor(private readonly files: FileStorage) {}

  execute(fileId: FileId): Promise<Blob | null> {
    return this.files.get(fileId).catch(() => null);
  }
}
