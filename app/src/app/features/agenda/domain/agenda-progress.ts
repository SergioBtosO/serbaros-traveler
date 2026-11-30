import { isRated, type Experience } from './experience';
import type { Schedule, ScheduleItem } from './schedule-builder';
import { serializeScheduleItemKey } from './schedule-item-key';

/** Elemento calificado para «Calificaciones» (P24). */
export interface RatedItem {
  readonly item: ScheduleItem;
  readonly experience: Experience;
}

/** Indicadores de la agenda (legacy l. 12560-12620). */
export interface AgendaProgress {
  readonly done: number;
  readonly total: number;
  /** Porcentaje redondeado de elementos hechos (RN-51); 0 si no hay elementos. */
  readonly percent: number;
  /** Actividades (partidas que no son alojamiento ni transporte, y entradas propias). */
  readonly activities: number;
  /** Media de las notas puestas, con un decimal; `null` si no hay ninguna (RN-49). */
  readonly averageRating: number | null;
  readonly ratings: number;
  readonly photos: number;
  readonly rated: readonly RatedItem[];
}

/**
 * Avance y nota media sobre el calendario actual (la ruta de agenda): las experiencias de elementos
 * que ya no están en el calendario (otra ruta, entrada borrada) no cuentan.
 */
export function agendaProgress(
  schedule: Schedule,
  experiences: ReadonlyMap<string, Experience>,
): AgendaProgress {
  let done = 0;
  let total = 0;
  let activities = 0;
  const rated: RatedItem[] = [];
  for (const day of schedule.days) {
    for (const item of day.items) {
      total += 1;
      if (item.kind === 'booking' || item.kind === 'entry') activities += 1;
      const experience = experiences.get(serializeScheduleItemKey(item.key));
      if (!experience) continue;
      if (experience.done) done += 1;
      if (isRated(experience)) rated.push({ item, experience });
    }
  }
  const stars = rated.flatMap(({ experience }) => (experience.rating ? [experience.rating] : []));
  const averageRating = stars.length
    ? Math.round((stars.reduce((sum, r) => sum + r, 0) / stars.length) * 10) / 10
    : null;
  return {
    done,
    total,
    percent: total ? Math.round((done / total) * 100) : 0,
    activities,
    averageRating,
    ratings: stars.length,
    photos: rated.filter(({ experience }) => experience.photo).length,
    rated,
  };
}
