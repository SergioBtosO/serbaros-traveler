import type { TripId } from '@/shared/kernel/domain/ids';

/** Entrada propia tal como la guardó el legacy (`trip.agenda.entries[]`, l. 13268-13276). */
export interface LegacyAgendaEntry {
  readonly id: string;
  readonly date: string;
  readonly time: string;
  readonly type: string;
  readonly location: string;
  readonly title: string;
  readonly notes: string;
}

/** Valoración legacy (`trip.agenda.meta[clave]`, l. 12331-12343). La foto es una data URL o `""`. */
export interface LegacyExperience {
  readonly done: boolean;
  readonly rating: number;
  readonly review: string;
  readonly photo: string;
}

/**
 * Lo que agenda consume del payload legacy pendiente (ADR-005, B1). Las claves de `experiences` son
 * las del legacy (`leg_<stopId>`, `hotel_<stopId>_<n>`, `bk_<itemId>`, `ent_<entryId>`): se recalculan
 * con `idMap` (`id nuevo → id legacy`) a `ScheduleItemKey`.
 */
export interface LegacyAgendaPayload {
  readonly tripId: TripId;
  readonly entries: readonly LegacyAgendaEntry[];
  readonly experiences: Readonly<Record<string, LegacyExperience>>;
  readonly idMap: Readonly<Record<string, string>>;
}

/**
 * Puerto de salida: lectura del payload legacy de la agenda (B1). Adaptador: ACL sobre
 * `GetPendingTripPayloadQuery` de data-portability. Consumirlo (con su `MigrationRecord`,
 * `sourceKey: 'localStorage#agenda-v1'`, y las fotos a `FileStorage`) es de la fase 2.
 */
export abstract class LegacyAgendaPayloadReader {
  abstract read(tripId: TripId): Promise<LegacyAgendaPayload | null>;
}
