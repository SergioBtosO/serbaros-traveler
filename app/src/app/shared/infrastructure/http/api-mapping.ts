import type { EntityMetadata } from '@/shared/kernel/domain/entity-metadata';
import type { FileRef } from '@/shared/kernel/domain/file-ref';
import type { FileId } from '@/shared/kernel/domain/ids';
import { isTransportMode, type TransportMode } from '@/shared/kernel/domain/transport-mode';
import type { Instant } from '@/shared/kernel/domain/time';
import type { Schemas } from './traveler-api';

const EPOCH = '1970-01-01T00:00:00.000Z' as Instant;

/** La API solo da fechas de algunos agregados; en el resto no se usan. */
export const apiMetadata = (
  version: number,
  createdAt: string = EPOCH,
  updatedAt: string = createdAt,
): EntityMetadata => ({
  version,
  createdAt: createdAt as Instant,
  updatedAt: updatedAt as Instant,
});

/** Una API más nueva puede traer un valor que esta app no conoce: se muestra como el genérico. */
export const known = <T extends string>(values: readonly T[], value: string, fallback: T): T =>
  (values as readonly string[]).includes(value) ? (value as T) : fallback;

export const toTransport = (value: string): TransportMode =>
  isTransportMode(value) ? value : 'car';
export const toOptionalTransport = (value: string | null): TransportMode | null =>
  value === null ? null : toTransport(value);

/** Un adjunto que aún no ha llegado (subida única a medias) no se puede ver: es como si no estuviera. */
export const toFileRef = (file: Schemas['FileRef'] | null): FileRef | null =>
  file?.status === 'ready'
    ? { fileId: file.fileId as FileId, mimeType: file.mimeType, sizeBytes: file.sizeBytes }
    : null;
