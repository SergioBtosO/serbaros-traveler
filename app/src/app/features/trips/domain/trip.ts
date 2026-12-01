import { domainError, type DomainError } from '@/shared/kernel/domain/domain-error';
import { isValidMetadata, type EntityMetadata } from '@/shared/kernel/domain/entity-metadata';
import { isCurrency } from '@/shared/kernel/domain/currency';
import { convertMoney, LEGACY_2026_11 } from '@/shared/kernel/domain/exchange-rates';
import { FILE_MIME_TYPES } from '@/shared/kernel/domain/file-ref';
import { geoPoint, type GeoPoint } from '@/shared/kernel/domain/geo-point';
import { isUuid } from '@/shared/kernel/domain/id';
import type { Money } from '@/shared/kernel/domain/money';
import type {
  GroupId,
  LegacyId,
  MemberId,
  OriginId,
  StopId,
  TravelerProfileId,
  TripId,
} from '@/shared/kernel/domain/ids';
import { err, ok, type Result } from '@/shared/kernel/domain/result';
import { cleanText, normalizeForComparison } from '@/shared/kernel/domain/text';
import { parseLocalDate } from '@/shared/kernel/domain/time';
import { isTransportMode } from '@/shared/kernel/domain/transport-mode';
import {
  DEFAULT_GROUP_TYPE,
  GROUP_TYPES,
  mergeGroupTypes,
  sameMemberSet,
  type Group,
  type GroupType,
} from './group';
import {
  DEFAULT_MEMBER_FIELDS_CONFIG,
  EMPTY_ITINERARY,
  LIVES_AT_DESTINATION,
  MEMBER_ROLES,
  MEMBER_STATUSES,
  paletteColor,
  PERSONAL_FIELDS,
  validateMemberData,
  type AttendanceStatus,
  type Member,
  type MemberFieldsConfig,
  type MemberItinerary,
  type MemberRole,
  type PersonalData,
  type Residence,
} from './member';
import { EMPTY_ORIGIN_PREFERENCES, type Origin, type OriginPreferences } from './origin';
import {
  createTripDefinition,
  MEMBERS_LIMIT,
  type TripDefinition,
  toDefinitionInput,
  type TripDefinitionInput,
} from './trip-definition';

/**
 * Agregado **Trip** (Trip Management, domain-model §4.1): definición, integrantes, orígenes, grupos y
 * configuración de datos solicitados. Es inmutable: cada comando devuelve un `Trip` nuevo o un error.
 * Los comandos no tocan `meta`: el caso de uso llama a `touch(meta, clock.now())` al guardar.
 */
export interface Trip {
  readonly id: TripId;
  readonly legacyId?: LegacyId;
  readonly definition: TripDefinition;
  readonly members: readonly Member[];
  readonly origins: readonly Origin[];
  readonly groups: readonly Group[];
  readonly fieldsConfig: MemberFieldsConfig;
  readonly meta: EntityMetadata;
}

const fail = (code: string, message: string): Result<never, DomainError> =>
  err(domainError(code, message));

// ---------------------------------------------------------------- definición

export interface CreateTripInput {
  readonly id: TripId;
  readonly definition: TripDefinitionInput;
  readonly meta: EntityMetadata;
  readonly fieldsConfig?: MemberFieldsConfig;
  readonly legacyId?: LegacyId;
}

/** Viaje nuevo, sin integrantes, orígenes ni grupos (RN-01 a RN-06). */
export function createTrip(input: CreateTripInput): Result<Trip, DomainError> {
  const definition = createTripDefinition(input.definition);
  if (!definition.ok) return definition;
  return ok({
    id: input.id,
    ...(input.legacyId ? { legacyId: input.legacyId } : {}),
    definition: definition.value,
    members: [],
    origins: [],
    groups: [],
    fieldsConfig: input.fieldsConfig ?? DEFAULT_MEMBER_FIELDS_CONFIG,
    meta: input.meta,
  });
}

/** D-33: la meta convertida a la nueva moneda base, con la versión de la tabla de tasas aplicada. */
export interface GoalConversion {
  readonly from: Money;
  readonly to: Money;
  readonly ratesVersion: string;
}

export interface UpdatedDefinition {
  readonly trip: Trip;
  readonly baseCurrencyChanged: boolean;
  readonly goalConversion: GoalConversion | null;
}

/**
 * Edita la definición. La moneda base se puede cambiar siempre (D-25, RN-05): el resultado indica si
 * cambió para que el caso de uso avise y recalcule las vistas dependientes. Con D-33, una meta que
 * estaba en la moneda base anterior se convierte a la nueva con la tabla `legacy-2026-11` (ADR-018),
 * con un único redondeo half-even; una meta en otra moneda, elegida a propósito, la conserva.
 */
export function updateTripDefinition(
  trip: Trip,
  input: TripDefinitionInput,
): Result<UpdatedDefinition, DomainError> {
  const definition = createTripDefinition(input);
  if (!definition.ok) return definition;
  const previousBase = trip.definition.baseCurrency;
  const baseCurrencyChanged = definition.value.baseCurrency !== previousBase;
  const goal = definition.value.budgetGoal;
  if (!baseCurrencyChanged || !goal || goal.amount.currency !== previousBase) {
    return ok({
      trip: { ...trip, definition: definition.value },
      baseCurrencyChanged,
      goalConversion: null,
    });
  }
  const converted = convertMoney(goal.amount, definition.value.baseCurrency, LEGACY_2026_11);
  return ok({
    trip: {
      ...trip,
      // Una meta que se redondea a 0 equivale a no tener meta, como en createTripDefinition.
      definition: {
        ...definition.value,
        budgetGoal: converted.amountMinor === 0 ? null : { ...goal, amount: converted },
      },
    },
    baseCurrencyChanged,
    goalConversion: { from: goal.amount, to: converted, ratesVersion: LEGACY_2026_11.version },
  });
}

// ---------------------------------------------------------------- integrantes

export interface MemberInput {
  readonly name: string;
  readonly role?: MemberRole;
  readonly status?: AttendanceStatus;
  readonly travelerProfileId?: TravelerProfileId | null;
  readonly livesIn?: Residence;
  readonly itinerary?: MemberItinerary;
  readonly personalData?: PersonalData;
}

export interface AddMemberInput extends MemberInput {
  readonly id: MemberId;
  readonly legacyId?: LegacyId;
  /** Por defecto, el de la paleta según la posición (RN-14). */
  readonly color?: string;
}

const activeCount = (members: readonly Member[]): number =>
  members.filter((m) => m.status !== 'inactive').length;

function checkActiveLimit(trip: Trip): Result<true, DomainError> {
  return activeCount(trip.members) >= MEMBERS_LIMIT
    ? fail('TRIP_MEMBERS_LIMIT', `Un viaje admite ${MEMBERS_LIMIT} integrantes como máximo`)
    : ok(true);
}

function withActiveMembers(trip: Trip, members: readonly Member[]): Trip {
  const membersMax = Math.max(trip.definition.membersMax, activeCount(members));
  return membersMax === trip.definition.membersMax
    ? { ...trip, members }
    : { ...trip, members, definition: { ...trip.definition, membersMax } };
}

function checkResidence(trip: Trip, livesIn: Residence): Result<true, DomainError> {
  if (livesIn === null || livesIn === LIVES_AT_DESTINATION) return ok(true);
  return trip.origins.some((o) => o.id === livesIn)
    ? ok(true)
    : fail('MEMBER_ORIGIN_NOT_FOUND', 'El origen del integrante no existe en el viaje');
}

function findMember(trip: Trip, id: MemberId): Result<Member, DomainError> {
  const member = trip.members.find((m) => m.id === id);
  return member ? ok(member) : fail('MEMBER_NOT_FOUND', 'El integrante no existe en el viaje');
}

const replaceMember = (trip: Trip, member: Member): Trip => ({
  ...trip,
  members: trip.members.map((m) => (m.id === member.id ? member : m)),
});

/**
 * Añade un integrante (RN-11, RN-13, RN-14). Si los integrantes activos superan `membersMax`, el máximo
 * sube automáticamente (RN-03), sin pasar de 99. Los integrantes de baja no cuentan.
 */
export function addMember(trip: Trip, input: AddMemberInput): Result<Trip, DomainError> {
  if (trip.members.some((m) => m.id === input.id)) {
    return fail('MEMBER_ID_DUPLICATED', 'Ya existe un integrante con ese id');
  }
  const limit = checkActiveLimit(trip);
  if (!limit.ok) return limit;
  const data = validateMemberData(input.name, input.personalData ?? {}, trip.fieldsConfig);
  if (!data.ok) return data;
  const livesIn = input.livesIn ?? null;
  const residence = checkResidence(trip, livesIn);
  if (!residence.ok) return residence;

  const member: Member = {
    id: input.id,
    ...(input.legacyId ? { legacyId: input.legacyId } : {}),
    name: data.value.name,
    role: input.role ?? 'traveler',
    status: input.status ?? 'confirmed',
    color: input.color ?? paletteColor(trip.members.length),
    travelerProfileId: input.travelerProfileId ?? null,
    livesIn,
    itinerary: input.itinerary ?? EMPTY_ITINERARY,
    personalData: data.value.personalData,
  };
  return ok(withActiveMembers(trip, [...trip.members, member]));
}

/** Edita los datos de un integrante (RN-11). El estado se cambia con `setMemberStatus`. */
export function updateMember(
  trip: Trip,
  id: MemberId,
  input: MemberInput,
): Result<Trip, DomainError> {
  const found = findMember(trip, id);
  if (!found.ok) return found;
  const current = found.value;
  const data = validateMemberData(input.name, input.personalData ?? {}, trip.fieldsConfig);
  if (!data.ok) return data;
  const livesIn = input.livesIn === undefined ? current.livesIn : input.livesIn;
  const residence = checkResidence(trip, livesIn);
  if (!residence.ok) return residence;
  if (input.status && current.status === 'inactive') {
    return fail('MEMBER_INACTIVE', 'El integrante está de baja');
  }
  return ok(
    replaceMember(trip, {
      ...current,
      name: data.value.name,
      role: input.role ?? current.role,
      status: input.status ?? current.status,
      travelerProfileId:
        input.travelerProfileId === undefined ? current.travelerProfileId : input.travelerProfileId,
      livesIn,
      itinerary: input.itinerary ?? current.itinerary,
      personalData: data.value.personalData,
    }),
  );
}

/**
 * Confirmado o pendiente (RN-13). También reactiva a un integrante dado de baja (D-32),
 * conservando su historial, sus grupos y su saldo y aplicando de nuevo RN-03.
 */
export function setMemberStatus(
  trip: Trip,
  id: MemberId,
  status: AttendanceStatus,
): Result<Trip, DomainError> {
  const found = findMember(trip, id);
  if (!found.ok) return found;
  if (found.value.status === status) return ok(trip);
  if (found.value.status === 'inactive') {
    const limit = checkActiveLimit(trip);
    if (!limit.ok) return limit;
  }
  const updated = replaceMember(trip, { ...found.value, status });
  return ok(found.value.status === 'inactive' ? withActiveMembers(trip, updated.members) : updated);
}

/**
 * Da de baja a un integrante (D-16): pasa a `inactive` y conserva su historial, sus grupos y su saldo.
 * Desaparece de las nuevas asignaciones (`isAssignable`), pero puede hacer o recibir pagos de liquidación.
 */
export function deactivateMember(trip: Trip, id: MemberId): Result<Trip, DomainError> {
  const found = findMember(trip, id);
  if (!found.ok) return found;
  if (found.value.status === 'inactive') return ok(trip);
  return ok(replaceMember(trip, { ...found.value, status: 'inactive' }));
}

/**
 * Borra físicamente un integrante **sin referencias** fuera del agregado (D-16). Las referencias en
 * partidas, pagos y aportes viven en otros agregados: el caso de uso las consulta y pasa el resultado.
 * Si las hay, devuelve `MEMBER_HAS_REFERENCES` y la UI ofrece la baja. Los grupos se limpian (RN-19).
 */
export function removeMember(
  trip: Trip,
  id: MemberId,
  options: { readonly hasExternalReferences: boolean },
): Result<Trip, DomainError> {
  const found = findMember(trip, id);
  if (!found.ok) return found;
  if (options.hasExternalReferences) {
    return fail(
      'MEMBER_HAS_REFERENCES',
      'El integrante tiene partidas, pagos o aportes: se da de baja en lugar de borrarlo',
    );
  }
  const groups = normalizeGroups(
    trip.groups.map((g) => ({ ...g, memberIds: g.memberIds.filter((m) => m !== id) })),
  );
  return ok({ ...trip, members: trip.members.filter((m) => m.id !== id), groups });
}

/** Configura los datos solicitados (RN-11). Se aplica al añadir o editar integrantes, no retroactivamente. */
export function configureMemberFields(trip: Trip, config: MemberFieldsConfig): Trip {
  return { ...trip, fieldsConfig: { ...config } };
}

/**
 * Propaga el nuevo nombre del Viajero a los integrantes enlazados con su perfil (RN-65,
 * `LinkedMemberRenamer`). Devuelve el mismo objeto si no hay ninguno enlazado.
 */
export function renameLinkedMembers(trip: Trip, profileId: TravelerProfileId, name: string): Trip {
  const clean = cleanText(name);
  if (!clean || !trip.members.some((m) => m.travelerProfileId === profileId)) return trip;
  return {
    ...trip,
    members: trip.members.map((m) =>
      m.travelerProfileId === profileId ? { ...m, name: clean } : m,
    ),
  };
}

// ---------------------------------------------------------------- orígenes

export interface OriginInput {
  readonly name: string;
  readonly countryName?: string;
  readonly point?: GeoPoint | null;
  readonly preferences?: OriginPreferences;
}

export interface AddOriginInput extends OriginInput {
  readonly id: OriginId;
  readonly legacyId?: LegacyId;
}

function checkOriginName(
  trip: Trip,
  name: string,
  exceptId: OriginId | null,
): Result<string, DomainError> {
  const clean = cleanText(name);
  if (!clean) return fail('ORIGIN_NAME_REQUIRED', 'El nombre del origen es obligatorio');
  const key = normalizeForComparison(clean);
  const duplicated = trip.origins.some(
    (o) => o.id !== exceptId && normalizeForComparison(o.name) === key,
  );
  return duplicated ? fail('ORIGIN_DUPLICATED', `${clean} ya es un origen`) : ok(clean);
}

/** Añade un origen con nombre único normalizado (RN-15). */
export function addOrigin(trip: Trip, input: AddOriginInput): Result<Trip, DomainError> {
  if (trip.origins.some((o) => o.id === input.id)) {
    return fail('ORIGIN_ID_DUPLICATED', 'Ya existe un origen con ese id');
  }
  const name = checkOriginName(trip, input.name, null);
  if (!name.ok) return name;
  const origin: Origin = {
    id: input.id,
    ...(input.legacyId ? { legacyId: input.legacyId } : {}),
    name: name.value,
    countryName: cleanText(input.countryName ?? ''),
    point: input.point ?? null,
    preferences: input.preferences ?? EMPTY_ORIGIN_PREFERENCES,
  };
  return ok({ ...trip, origins: [...trip.origins, origin] });
}

export function updateOrigin(
  trip: Trip,
  id: OriginId,
  input: OriginInput,
): Result<Trip, DomainError> {
  const current = trip.origins.find((o) => o.id === id);
  if (!current) return fail('ORIGIN_NOT_FOUND', 'El origen no existe en el viaje');
  const name = checkOriginName(trip, input.name, id);
  if (!name.ok) return name;
  const origin: Origin = {
    ...current,
    name: name.value,
    countryName:
      input.countryName === undefined ? current.countryName : cleanText(input.countryName),
    point: input.point === undefined ? current.point : input.point,
    preferences: input.preferences ?? current.preferences,
  };
  return ok({ ...trip, origins: trip.origins.map((o) => (o.id === id ? origin : o)) });
}

/** Quita un origen y deja a sus integrantes sin origen (RN-16). La confirmación es de la UI. */
export function removeOrigin(trip: Trip, id: OriginId): Result<Trip, DomainError> {
  if (!trip.origins.some((o) => o.id === id)) {
    return fail('ORIGIN_NOT_FOUND', 'El origen no existe en el viaje');
  }
  return ok({
    ...trip,
    origins: trip.origins.filter((o) => o.id !== id),
    members: trip.members.map((m) => (m.livesIn === id ? { ...m, livesIn: null } : m)),
  });
}

/**
 * Quién vive en un origen o en el destino (legacy M08 «Personas que viven allí», l. 14030): los
 * integrantes de la lista pasan a vivir ahí y los que vivían ahí y ya no están en la lista quedan sin
 * origen. Un integrante solo vive en un sitio, así que los de la lista dejan su origen anterior.
 */
export function setResidents(
  trip: Trip,
  residence: OriginId | typeof LIVES_AT_DESTINATION,
  memberIds: readonly MemberId[],
): Result<Trip, DomainError> {
  const exists = checkResidence(trip, residence);
  if (!exists.ok) return exists;
  const unknown = memberIds.find((id) => !trip.members.some((m) => m.id === id));
  if (unknown) return fail('MEMBER_NOT_FOUND', 'El integrante no existe en el viaje');
  const chosen = new Set<MemberId>(memberIds);
  return ok({
    ...trip,
    members: trip.members.map((m) =>
      chosen.has(m.id)
        ? { ...m, livesIn: residence }
        : m.livesIn === residence
          ? { ...m, livesIn: null }
          : m,
    ),
  });
}

// ---------------------------------------------------------------- grupos

export interface SaveGroupInput {
  /** Si ya existe, se edita; si no, se crea. */
  readonly id: GroupId;
  readonly name: string;
  readonly types: readonly GroupType[];
  readonly memberIds: readonly MemberId[];
  readonly legacyId?: LegacyId;
}

/**
 * Crea o edita un grupo personalizado (RN-19): nombre y al menos un integrante existente; sin tipo,
 * «Grupo». Si otro grupo tiene exactamente las mismas personas, se le suman los tipos en lugar de
 * duplicarlo y, si se estaba editando, el grupo editado desaparece. `groupId` es el grupo resultante.
 */
export function saveGroup(
  trip: Trip,
  input: SaveGroupInput,
): Result<{ trip: Trip; groupId: GroupId; merged: boolean }, DomainError> {
  const name = cleanText(input.name);
  const memberIds = [...new Set(input.memberIds)];
  if (!name || memberIds.length === 0) {
    return fail('GROUP_INCOMPLETE', 'Escribe un nombre y selecciona al menos un integrante');
  }
  if (!memberIds.every((id) => trip.members.some((m) => m.id === id))) {
    return fail('GROUP_MEMBER_NOT_FOUND', 'El grupo incluye un integrante que no existe');
  }
  const types: GroupType[] = input.types.length ? [...new Set(input.types)] : [DEFAULT_GROUP_TYPE];

  const twin = trip.groups.find((g) => g.id !== input.id && sameMemberSet(g.memberIds, memberIds));
  if (twin) {
    const groups = trip.groups
      .filter((g) => g.id !== input.id)
      .map((g) => (g.id === twin.id ? { ...g, types: mergeGroupTypes(g.types, types) } : g));
    return ok({ trip: { ...trip, groups }, groupId: twin.id, merged: true });
  }

  const existing = trip.groups.find((g) => g.id === input.id);
  const group: Group = {
    id: input.id,
    ...((existing?.legacyId ?? input.legacyId)
      ? { legacyId: existing?.legacyId ?? input.legacyId }
      : {}),
    name,
    types,
    memberIds,
  };
  const groups = existing
    ? trip.groups.map((g) => (g.id === input.id ? group : g))
    : [...trip.groups, group];
  return ok({ trip: { ...trip, groups }, groupId: input.id, merged: false });
}

export function removeGroup(trip: Trip, id: GroupId): Result<Trip, DomainError> {
  if (!trip.groups.some((g) => g.id === id)) {
    return fail('GROUP_NOT_FOUND', 'El grupo no existe en el viaje');
  }
  return ok({ ...trip, groups: trip.groups.filter((g) => g.id !== id) });
}

/**
 * Restablece RN-19 tras quitar personas: descarta los grupos vacíos y fusiona en el primero los que
 * se han quedado con el mismo conjunto de personas.
 */
export function normalizeGroups(groups: readonly Group[]): Group[] {
  const out: Group[] = [];
  for (const group of groups) {
    if (group.memberIds.length === 0) continue;
    const index = out.findIndex((g) => sameMemberSet(g.memberIds, group.memberIds));
    if (index >= 0)
      out[index] = { ...out[index], types: mergeGroupTypes(out[index].types, group.types) };
    else out.push(group);
  }
  return out;
}

// ---------------------------------------------------------------- copia del viaje

export interface CopyTripInput {
  readonly id: TripId;
  /** Título de la copia, p. ej. «{título} (Copia)» (paridad con el legacy). */
  readonly title: string;
  readonly meta: EntityMetadata;
  readonly newId: () => string;
  /** Mapa de paradas original → copia que devuelve `copyTripPlan`. */
  readonly stopIdMap: ReadonlyMap<StopId, StopId>;
  /**
   * Mapa opcional de integrantes original → copia (cuando `DuplicateTrip` los genera antes para
   * remapear dependientes: bookings, pagos y fondo común). Si falta, se generan con `newId`.
   */
  readonly memberIdMap?: ReadonlyMap<MemberId, MemberId>;
}

/**
 * Copia completa del viaje para `DuplicateTrip` (ADR-019): integrantes, orígenes y grupos reciben ids
 * nuevos de `newId`. Se remapean `livesIn`, `memberIds` de los grupos y las paradas del itinerario y
 * de las preferencias de origen con `stopIdMap` (una parada que no esté en el mapa queda a `null`).
 * Se conservan `travelerProfileId` y la PII. No se heredan los `legacyId`.
 */
export function copyTrip(trip: Trip, input: CopyTripInput): Result<Trip, DomainError> {
  const definition = createTripDefinition({
    ...toDefinitionInput(trip.definition),
    title: input.title,
  });
  if (!definition.ok) return definition;

  const stop = (id: StopId | null): StopId | null =>
    id ? (input.stopIdMap.get(id) ?? null) : null;
  const originIds = new Map<OriginId, OriginId>();
  const origins: Origin[] = trip.origins.map((origin) => {
    const id = input.newId() as OriginId;
    originIds.set(origin.id, id);
    return {
      id,
      name: origin.name,
      countryName: origin.countryName,
      point: origin.point,
      preferences: {
        ...origin.preferences,
        joinStopId: stop(origin.preferences.joinStopId),
        leaveStopId: stop(origin.preferences.leaveStopId),
      },
    };
  });

  const memberIds = new Map<MemberId, MemberId>();
  const members: Member[] = trip.members.map((member) => {
    const id = input.memberIdMap?.get(member.id) ?? (input.newId() as MemberId);
    memberIds.set(member.id, id);
    const copy: Mutable<Member> = {
      ...member,
      id,
      livesIn:
        member.livesIn === null || member.livesIn === LIVES_AT_DESTINATION
          ? member.livesIn
          : (originIds.get(member.livesIn) ?? null),
      itinerary: {
        ...member.itinerary,
        joinStopId: stop(member.itinerary.joinStopId),
        leaveStopId: stop(member.itinerary.leaveStopId),
      },
    };
    delete copy.legacyId;
    return copy;
  });

  const groups: Group[] = trip.groups.map((group) => ({
    id: input.newId() as GroupId,
    name: group.name,
    types: [...group.types],
    memberIds: group.memberIds.map((id) => memberIds.get(id) ?? id),
  }));

  const copy: Trip = {
    id: input.id,
    definition: definition.value,
    members,
    origins,
    groups,
    fieldsConfig: { ...trip.fieldsConfig },
    meta: input.meta,
  };
  return validateTrip(copy);
}

type Mutable<T> = { -readonly [K in keyof T]: T[K] };

// ---------------------------------------------------------------- rehidratación

const HEX_COLOR = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;
const isIn = (values: readonly string[], value: unknown): boolean =>
  typeof value === 'string' && values.includes(value);
const isOptionalUuid = (value: string | null | undefined): boolean =>
  value === null || value === undefined || isUuid(value);
const isOptionalMode = (value: unknown): boolean => value === null || isTransportMode(value);

/**
 * Forma de los datos rehidratados o importados (M4, segunda opinión de S03): UUID en todos los ids y
 * referencias, enumerados conocidos, fechas reales y colores hexadecimales. Los comandos ya lo
 * garantizan por tipos; esto protege la entrada externa, que llega sin comprobar.
 */
function checkTripShape(trip: Trip): Result<true, DomainError> {
  if (!isUuid(trip.id)) return fail('TRIP_ID_INVALID', 'El id del viaje no es un UUID');
  const { dates, baseCurrency, budgetGoal, cover } = trip.definition;
  for (const date of [dates.start, dates.end]) {
    if (date !== null && !parseLocalDate(date)) {
      return fail('TRIP_DATE_INVALID', 'Una fecha del viaje no es una fecha YYYY-MM-DD válida');
    }
  }
  if (!isCurrency(baseCurrency) || (budgetGoal && !isCurrency(budgetGoal.amount.currency))) {
    return fail('CURRENCY_INVALID', 'Moneda no soportada');
  }
  if (
    budgetGoal &&
    (!isIn(['person', 'group'], budgetGoal.scope) ||
      !Number.isSafeInteger(budgetGoal.amount.amountMinor))
  ) {
    return fail('TRIP_BUDGET_GOAL_INVALID', 'Meta de presupuesto no válida');
  }
  if (
    cover &&
    (!isUuid(cover.fileId) ||
      !isIn(FILE_MIME_TYPES, cover.mimeType) ||
      !Number.isSafeInteger(cover.sizeBytes) ||
      cover.sizeBytes < 0)
  ) {
    return fail('TRIP_COVER_INVALID', 'Portada no válida');
  }
  if (!PERSONAL_FIELDS.every((f) => isIn(['optional', 'required'], trip.fieldsConfig[f]))) {
    return fail('FIELDS_CONFIG_INVALID', 'Configuración de datos solicitados no válida');
  }

  for (const member of trip.members) {
    if (!isUuid(member.id)) return fail('MEMBER_ID_INVALID', 'Un integrante no tiene un UUID');
    if (!isIn(MEMBER_ROLES, member.role)) {
      return fail('MEMBER_ROLE_INVALID', 'Rol de integrante no válido');
    }
    if (!isIn(MEMBER_STATUSES, member.status)) {
      return fail('MEMBER_STATUS_INVALID', 'Estado de integrante no válido');
    }
    if (typeof member.color !== 'string' || !HEX_COLOR.test(member.color)) {
      return fail('MEMBER_COLOR_INVALID', 'Color de integrante no válido');
    }
    if (!isOptionalUuid(member.travelerProfileId)) {
      return fail('MEMBER_PROFILE_ID_INVALID', 'El perfil enlazado no es un UUID');
    }
    const itinerary = member.itinerary;
    if (!isOptionalUuid(itinerary.joinStopId) || !isOptionalUuid(itinerary.leaveStopId)) {
      return fail('MEMBER_STOP_REF_INVALID', 'Una parada del itinerario no es un UUID');
    }
    if (!isOptionalMode(itinerary.arrivalMode) || !isOptionalMode(itinerary.departureMode)) {
      return fail('TRANSPORT_MODE_INVALID', 'Medio de transporte no válido');
    }
    const birthDate = member.personalData.birthDate;
    if (birthDate !== undefined && !parseLocalDate(birthDate)) {
      return fail('MEMBER_BIRTHDATE_INVALID', 'Fecha de nacimiento no válida');
    }
  }

  for (const origin of trip.origins) {
    if (!isUuid(origin.id)) return fail('ORIGIN_ID_INVALID', 'Un origen no tiene un UUID');
    if (origin.point) {
      const point = geoPoint(origin.point.lat, origin.point.lon);
      if (!point.ok) return point;
    }
    const pref = origin.preferences;
    if (!isOptionalUuid(pref.joinStopId) || !isOptionalUuid(pref.leaveStopId)) {
      return fail('ORIGIN_STOP_REF_INVALID', 'Una parada del origen no es un UUID');
    }
    if (!isOptionalMode(pref.arrivalMode) || !isOptionalMode(pref.departureMode)) {
      return fail('TRANSPORT_MODE_INVALID', 'Medio de transporte no válido');
    }
  }

  for (const group of trip.groups) {
    if (!isUuid(group.id)) return fail('GROUP_ID_INVALID', 'Un grupo no tiene un UUID');
    if (!group.types.every((t) => isIn(GROUP_TYPES, t))) {
      return fail('GROUP_TYPE_INVALID', 'Tipo de grupo no válido');
    }
  }
  return ok(true);
}

const hasDuplicates = (values: readonly string[]): boolean =>
  new Set(values).size !== values.length;

/**
 * Comprueba todas las invariantes de un `Trip` rehidratado (repositorio, migrador o importación).
 * Devuelve el primer error encontrado. Los comandos ya las garantizan; esto protege la entrada externa.
 */
export function validateTrip(trip: Trip): Result<Trip, DomainError> {
  const definition = createTripDefinition({
    title: trip.definition.title,
    startDate: trip.definition.dates.start,
    endDate: trip.definition.dates.end,
    membersMin: trip.definition.membersMin,
    membersMax: trip.definition.membersMax,
    baseCurrency: trip.definition.baseCurrency,
    budgetGoal: trip.definition.budgetGoal,
    cover: trip.definition.cover,
  });
  if (!definition.ok) return definition;
  const shape = checkTripShape(trip);
  if (!shape.ok) return shape;
  if (!isValidMetadata(trip.meta)) return fail('TRIP_METADATA_INVALID', 'Metadatos no válidos');

  if (hasDuplicates(trip.members.map((m) => m.id))) {
    return fail('MEMBER_ID_DUPLICATED', 'Hay integrantes con el mismo id');
  }
  // RN-03 solo sube el máximo al añadir: el legacy deja editarlo por debajo, así que no se exige aquí.
  // RN-11 tampoco es retroactiva: solo se comprueba el nombre, no los campos obligatorios de ahora.
  for (const member of trip.members) {
    const data = validateMemberData(member.name, member.personalData, DEFAULT_MEMBER_FIELDS_CONFIG);
    if (!data.ok) return data;
    const residence = checkResidence(trip, member.livesIn);
    if (!residence.ok) return residence;
  }

  if (hasDuplicates(trip.origins.map((o) => o.id))) {
    return fail('ORIGIN_ID_DUPLICATED', 'Hay orígenes con el mismo id');
  }
  if (hasDuplicates(trip.origins.map((o) => normalizeForComparison(o.name)))) {
    return fail('ORIGIN_DUPLICATED', 'Hay orígenes con el mismo nombre');
  }
  if (trip.origins.some((o) => !cleanText(o.name))) {
    return fail('ORIGIN_NAME_REQUIRED', 'Hay un origen sin nombre');
  }

  if (hasDuplicates(trip.groups.map((g) => g.id))) {
    return fail('GROUP_ID_DUPLICATED', 'Hay grupos con el mismo id');
  }
  const memberIds = new Set(trip.members.map((m) => m.id));
  for (const [index, group] of trip.groups.entries()) {
    if (!cleanText(group.name) || group.memberIds.length === 0 || group.types.length === 0) {
      return fail('GROUP_INCOMPLETE', 'Hay un grupo sin nombre, sin tipo o sin integrantes');
    }
    if (!group.memberIds.every((id) => memberIds.has(id))) {
      return fail('GROUP_MEMBER_NOT_FOUND', 'Un grupo incluye un integrante que no existe');
    }
    if (trip.groups.slice(0, index).some((g) => sameMemberSet(g.memberIds, group.memberIds))) {
      return fail('GROUP_DUPLICATED', 'Dos grupos tienen las mismas personas');
    }
  }
  return ok(trip);
}
