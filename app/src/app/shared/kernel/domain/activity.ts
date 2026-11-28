import type { Instant } from './time';

/** Categorías de la bitácora (legacy `HISTORY_META`, l. 7670). */
export const ACTIVITY_CATEGORIES = [
  'route',
  'budget',
  'member',
  'trip',
  'booking',
  'agenda',
  'balance',
] as const;
export type ActivityCategory = (typeof ACTIVITY_CATEGORIES)[number];

export const isActivityCategory = (value: string): value is ActivityCategory =>
  (ACTIVITY_CATEGORIES as readonly string[]).includes(value);

/** Máximo de entradas por viaje (RN-10, legacy `logTripChange`, l. 7689). */
export const ACTIVITY_LIMIT = 50;

/**
 * Entrada de la bitácora del viaje (RN-10). `text` no lleva nombres de integrantes: los cita por su
 * id con `memberRef`, y se resuelven al leer (ADR-007). Las entradas importadas del legacy conservan
 * su mensaje tal cual.
 */
export interface ActivityEntry {
  readonly id: string;
  readonly tripId: string;
  readonly at: Instant;
  readonly category: ActivityCategory;
  readonly text: string;
  /** `true` si viene del historial legacy importado (texto original, sin referencias). */
  readonly imported: boolean;
}

/** Lo que un caso de uso anota: la categoría y el texto. */
export interface ActivityNote {
  readonly category: ActivityCategory;
  readonly text: string;
}

const MEMBER_REF = /\{\{m:([0-9a-f-]{36})\}\}/g;

/** Referencia a un integrante dentro del texto de una entrada. */
export const memberRef = (memberId: string): string => `{{m:${memberId}}}`;

/** El texto con los nombres actuales; un integrante que ya no está aparece como «un integrante». */
export function renderActivityText(text: string, nameOf: (memberId: string) => string | null) {
  return text.replace(MEMBER_REF, (_, id: string) => nameOf(id) ?? 'un integrante');
}
