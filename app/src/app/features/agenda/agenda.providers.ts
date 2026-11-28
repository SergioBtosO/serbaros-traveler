import { type EnvironmentProviders, makeEnvironmentProviders } from '@angular/core';
import { GetAgendaSummariesQuery } from './application/agenda-summaries.query';
import { BookingItemsReader } from './application/booking-items-reader';
import { LegacyAgendaPayloadReader } from './application/legacy-agenda-payload-reader';
import { CopyTripAgenda, RemoveTripAgenda } from './application/trip-agenda.use-cases';
import { BookingsBookingItemsReader } from './infrastructure/acl/bookings-booking-items-reader';
import { PendingPayloadAgendaReader } from './infrastructure/acl/pending-payload-agenda-reader';
import {
  NullCopyTripAgenda,
  NullGetAgendaSummariesQuery,
  NullRemoveTripAgenda,
} from './infrastructure/null/null-agenda-contracts';

/**
 * Composición DI de agenda (arranque de S05). Va en el inyector diferido del shell (ADR-023). La fase 2
 * añade `AgendaEntryRepository`, `ExperienceRepository` (Dexie), el lector de la ruta de agenda sobre
 * `GetAgendaStopsQuery` de planning y los casos de uso, y cambia los adaptadores nulos. El calendario es
 * derivado (no hay caché que invalidar en V1), así que agenda no se suscribe a `AgendaRouteChanged`.
 */
export function provideAgendaFeature(): EnvironmentProviders {
  return makeEnvironmentProviders([
    { provide: BookingItemsReader, useClass: BookingsBookingItemsReader },
    { provide: LegacyAgendaPayloadReader, useClass: PendingPayloadAgendaReader },
    { provide: GetAgendaSummariesQuery, useClass: NullGetAgendaSummariesQuery },
    { provide: CopyTripAgenda, useClass: NullCopyTripAgenda },
    { provide: RemoveTripAgenda, useClass: NullRemoveTripAgenda },
  ]);
}
