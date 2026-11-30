import { domainError, type DomainError } from '@/shared/kernel/domain/domain-error';
import type { EntityMetadata } from '@/shared/kernel/domain/entity-metadata';
import type { FileRef } from '@/shared/kernel/domain/file-ref';
import type { TripId } from '@/shared/kernel/domain/ids';
import { err, ok, type Result } from '@/shared/kernel/domain/result';
import type { ScheduleItemKey } from './schedule-item-key';

/** Nota de 1 a 5 estrellas (RN-49). Sin nota es `null` (el legacy guardaba 0). */
export type Rating = 1 | 2 | 3 | 4 | 5;

export function parseRating(value: number | null): Result<Rating | null, DomainError> {
  if (value === null || value === 0) return ok(null);
  return Number.isInteger(value) && value >= 1 && value <= 5
    ? ok(value as Rating)
    : err(domainError('EXPERIENCE_RATING_INVALID', 'La nota va de 1 a 5 estrellas'));
}

/**
 * Experiencia de un elemento del calendario (raíz simple, clave `[tripId+itemKey]`, domain-model
 * §4.4): hecho, nota, reseña y foto (M10, RN-49, RN-50). La foto es un `FileRef` (ADR-017).
 */
export interface Experience {
  readonly tripId: TripId;
  readonly itemKey: ScheduleItemKey;
  readonly done: boolean;
  readonly rating: Rating | null;
  readonly review: string;
  readonly photo: FileRef | null;
  readonly meta: EntityMetadata;
}

export interface ExperiencePatch {
  readonly done?: boolean;
  readonly rating?: number | null;
  readonly review?: string;
}

export function emptyExperience(
  tripId: TripId,
  itemKey: ScheduleItemKey,
  meta: EntityMetadata,
): Experience {
  return { tripId, itemKey, done: false, rating: null, review: '', photo: null, meta };
}

/** Aplica hecho, nota o reseña. No toca `meta` ni la foto. */
export function reviseExperience(
  experience: Experience,
  patch: ExperiencePatch,
): Result<Experience, DomainError> {
  let rating = experience.rating;
  if (patch.rating !== undefined) {
    const parsed = parseRating(patch.rating);
    if (!parsed.ok) return parsed;
    rating = parsed.value;
  }
  return ok({
    ...experience,
    done: patch.done ?? experience.done,
    rating,
    review: patch.review !== undefined ? patch.review.trim() : experience.review,
  });
}

export function withPhoto(experience: Experience, photo: FileRef | null): Experience {
  return { ...experience, photo };
}

/** Sin nada que guardar: no está hecha, ni tiene nota, reseña o foto. */
export function isBlankExperience(experience: Experience): boolean {
  return !experience.done && experience.rating === null && !experience.review && !experience.photo;
}

/** Tiene algo que enseñar en «Calificaciones» (P24): nota, reseña o foto (legacy l. 12574). */
export function isRated(experience: Experience): boolean {
  return experience.rating !== null || !!experience.review || !!experience.photo;
}
