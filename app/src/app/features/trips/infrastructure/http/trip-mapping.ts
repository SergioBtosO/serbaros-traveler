import { dateRange } from '@/shared/kernel/domain/date-range';
import type { ActivityEntry } from '@/shared/kernel/domain/activity';
import type { GroupId, MemberId, OriginId, StopId, TripId } from '@/shared/kernel/domain/ids';
import type { Instant, LocalDate } from '@/shared/kernel/domain/time';
import {
  apiMetadata,
  known,
  toFileRef,
  toOptionalTransport,
} from '@/shared/infrastructure/http/api-mapping';
import type { Schemas } from '@/shared/infrastructure/http/traveler-api';
import { DEFAULT_GROUP_TYPE, GROUP_TYPES } from '../../domain/group';
import {
  LIVES_AT_DESTINATION,
  MEMBER_ROLES,
  MEMBER_STATUSES,
  PERSONAL_FIELDS,
  type Member,
  type PersonalData,
  type Residence,
} from '../../domain/member';
import type { OriginPreferences } from '../../domain/origin';
import type { Trip } from '../../domain/trip';
import type { TripDefinition } from '../../domain/trip-definition';

type StopRefs = Schemas['OriginPreferences'];

const toStops = (value: StopRefs): OriginPreferences => ({
  joinStopId: value.joinStopId as StopId | null,
  leaveStopId: value.leaveStopId as StopId | null,
  arrivalMode: toOptionalTransport(value.arrivalMode),
  departureMode: toOptionalTransport(value.departureMode),
});

const toResidence = (value: Schemas['Residence']): Residence =>
  value.kind === 'origin'
    ? (value.originId as OriginId)
    : value.kind === 'destination'
      ? LIVES_AT_DESTINATION
      : null;

export const fromResidence = (value: OriginId | typeof LIVES_AT_DESTINATION) =>
  value === LIVES_AT_DESTINATION
    ? { kind: 'destination' as const }
    : { kind: 'origin' as const, originId: value };

export const fromOptionalResidence = (value: Residence): Schemas['Residence'] =>
  value === null ? { kind: 'none' } : fromResidence(value);

/**
 * Los datos personales **no** vienen con el viaje: se piden aparte y con su propio permiso. Aquí
 * `personalData` queda vacío, que significa «sin leer», no «sin datos».
 */
const toMember = (value: Schemas['Member']): Member => ({
  id: value.id as MemberId,
  name: value.name,
  role: known(MEMBER_ROLES, value.role, 'traveler'),
  status: known(MEMBER_STATUSES, value.status, 'pending'),
  color: value.color,
  travelerProfileId: null,
  livesIn: toResidence(value.livesIn),
  itinerary: { ...toStops(value.itinerary), returnTo: value.itinerary.returnTo },
  personalData: {},
});

function toDates(start: string | null, end: string | null) {
  const range = dateRange(start as LocalDate | null, end as LocalDate | null);
  return range.ok ? range.value : { start: null, end: null };
}

export const toTrip = (value: Schemas['Trip']): Trip => ({
  id: value.id as TripId,
  definition: {
    title: value.definition.title,
    dates: toDates(value.definition.startDate, value.definition.endDate),
    membersMin: value.definition.membersMin,
    membersMax: value.definition.membersMax,
    baseCurrency: value.definition.baseCurrency,
    budgetGoal: value.budgetGoal,
    cover: toFileRef(value.cover),
  },
  members: value.members.map(toMember),
  origins: value.origins.map((origin) => ({
    id: origin.id as OriginId,
    name: origin.name,
    countryName: origin.countryName,
    point: origin.point,
    preferences: toStops(origin.preferences),
  })),
  groups: value.groups.map((group) => ({
    id: group.id as GroupId,
    name: group.name,
    types: group.types.map((type) => known(GROUP_TYPES, type, DEFAULT_GROUP_TYPE)),
    memberIds: group.memberIds as readonly MemberId[],
  })),
  fieldsConfig: value.fieldsConfig,
  meta: apiMetadata(value.version, value.createdAt, value.updatedAt),
});

export const fromDefinition = (value: TripDefinition): Schemas['TripDefinition'] => ({
  title: value.title,
  startDate: value.dates.start,
  endDate: value.dates.end,
  membersMin: value.membersMin,
  membersMax: value.membersMax,
  baseCurrency: value.baseCurrency,
});

export function toPersonalData(value: Schemas['PersonalDataFields']): PersonalData {
  const entries = PERSONAL_FIELDS.flatMap((field) =>
    value[field] === null ? [] : [[field, value[field]]],
  );
  return Object.fromEntries(entries) as PersonalData;
}

export const fromPersonalData = (value: PersonalData): Schemas['PersonalDataFields'] => ({
  birthDate: value.birthDate || null,
  document: value.document || null,
  city: value.city || null,
  country: value.country || null,
  phone: value.phone || null,
  email: value.email || null,
});

export const toActivity = (tripId: TripId, value: Schemas['ActivityEntry']): ActivityEntry => ({
  id: value.id,
  tripId,
  at: value.at as Instant,
  category: value.category,
  text: value.text,
  imported: false,
});
