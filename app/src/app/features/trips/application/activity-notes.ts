import { memberRef, type ActivityNote } from '@/shared/kernel/domain/activity';
import type { GroupId, OriginId } from '@/shared/kernel/domain/ids';
import type { AttendanceStatus } from '../domain/member';
import type { Trip } from '../domain/trip';

/**
 * Textos de la bitácora de Trip Management (RN-10), los de `logTripChange` del legacy. Los
 * integrantes se citan por id (`memberRef`) y su nombre se pone al leer (ADR-007). Los grupos van sin
 * nombre, porque lo escribe el usuario y puede llevar datos personales.
 */

const member = (text: string): ActivityNote => ({ category: 'member', text });
const route = (text: string): ActivityNote => ({ category: 'route', text });

const originName = (trip: Trip, originId: OriginId) =>
  trip.origins.find((o) => o.id === originId)?.name ?? 'un origen';

const STATUS_LABELS: Readonly<Record<AttendanceStatus, string>> = {
  confirmed: 'Confirmado',
  pending: 'Pendiente',
};

export const TRIP_ACTIVITY = {
  definitionUpdated: (trip: Trip): ActivityNote => ({
    category: 'trip',
    text: `Se actualizó la definición del viaje "${trip.definition.title}"`,
  }),
  memberAdded: (memberId: string) => member(`Nuevo integrante añadido: ${memberRef(memberId)}`),
  memberUpdated: (memberId: string) => member(`Integrante actualizado: ${memberRef(memberId)}`),
  memberStatus: (memberId: string, status: AttendanceStatus) =>
    member(`${memberRef(memberId)} marcado como ${STATUS_LABELS[status]}`),
  memberDeactivated: (memberId: string) => member(`${memberRef(memberId)} dado de baja`),
  memberRemoved: () => member('Integrante eliminado'),
  fieldsConfigured: () =>
    member('Se actualizó la configuración de datos solicitados a integrantes'),
  groupSaved: (trip: Trip, groupId: GroupId, isNew: boolean) => {
    const people = trip.groups.find((g) => g.id === groupId)?.memberIds.length ?? 0;
    return member(`Grupo ${isNew ? 'creado' : 'actualizado'} (${people} integrantes)`);
  },
  groupRemoved: () => member('Grupo eliminado'),
  originAdded: (trip: Trip, originId: OriginId) =>
    route(`Origen añadido: ${originName(trip, originId)}`),
  originUpdated: (trip: Trip, originId: OriginId) =>
    route(`Origen ${originName(trip, originId)} actualizado`),
  originRemoved: (before: Trip, originId: OriginId) =>
    route(`Origen eliminado: ${originName(before, originId)}`),
  residentsSet: (count: number) =>
    member(`Residencia actualizada: ${count} ${count === 1 ? 'persona' : 'personas'}`),
};
