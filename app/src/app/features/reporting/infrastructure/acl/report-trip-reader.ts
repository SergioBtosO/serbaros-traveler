import { Injectable, inject } from '@angular/core';
import { GetTripQuery, type Member, type Trip } from '@/features/trips/public-api';
import type { TripId } from '@/shared/kernel/domain/ids';
import { ReportTripReader } from '../../application/report-ports';
import type { ReportMember, ReportTripHeader } from '../../application/trip-report-model';

/** Rol del integrante (legacy `#mf-role`, l. 4425). */
const ROLE_LABELS: Readonly<Record<Member['role'], string>> = {
  organizer: 'Organizador',
  traveler: 'Viajero',
  partner: 'Pareja',
  guest: 'Invitado',
};

/**
 * Proyección sin PII (ADR-007, D-07): solo nombre, rol y estado. Se construye campo a campo para que
 * nada de `personalData` (documento, nacimiento, teléfono, correo, ciudad, país) llegue al informe.
 */
export function toReportMember(member: Member): ReportMember {
  return { name: member.name, role: ROLE_LABELS[member.role], status: member.status };
}

export function toReportHeader(trip: Trip): ReportTripHeader {
  const d = trip.definition;
  return {
    title: d.title,
    startDate: d.dates.start,
    endDate: d.dates.end,
    membersMin: d.membersMin,
    membersMax: d.membersMax,
    baseCurrency: d.baseCurrency,
    members: trip.members.map(toReportMember),
  };
}

/** Adaptador ACL de `ReportTripReader` sobre `GetTripQuery` de trips (DR-07). */
@Injectable()
export class TripsReportTripReader extends ReportTripReader {
  private readonly getTrip = inject(GetTripQuery);

  async read(tripId: TripId): Promise<ReportTripHeader | null> {
    const trip = await this.getTrip.execute(tripId);
    return trip ? toReportHeader(trip) : null;
  }
}
