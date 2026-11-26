import { domainError, type DomainError } from '@/shared/kernel/domain/domain-error';
import type {
  LegacyId,
  MemberId,
  OriginId,
  StopId,
  TravelerProfileId,
} from '@/shared/kernel/domain/ids';
import { err, ok, type Result } from '@/shared/kernel/domain/result';
import { cleanText } from '@/shared/kernel/domain/text';
import type { LocalDate } from '@/shared/kernel/domain/time';
import type { TransportMode } from '@/shared/kernel/domain/transport-mode';

/**
 * Roles del integrante (RN-13). No tienen efecto funcional en V1 (D-23). Etiquetas del legacy:
 * `organizer` Organizador, `traveler` Viajero, `partner` Pareja, `guest` Invitado.
 */
export const MEMBER_ROLES = ['organizer', 'traveler', 'partner', 'guest'] as const;
export type MemberRole = (typeof MEMBER_ROLES)[number];

/**
 * Estado del integrante (RN-13, D-16 y D-32). `inactive` es la **baja**: no recibe nuevas
 * asignaciones (pagador, participante ni nuevo aporte) pero conserva su historial, sus grupos y su
 * saldo, y puede reactivarse a `confirmed` o `pending` con `setMemberStatus`.
 */
export const MEMBER_STATUSES = ['confirmed', 'pending', 'inactive'] as const;
export type MemberStatus = (typeof MEMBER_STATUSES)[number];
/** Estados activos (confirmado o pendiente). La baja llega por `deactivateMember` y se reactiva con `setMemberStatus` (D-32). */
export type AttendanceStatus = Exclude<MemberStatus, 'inactive'>;

/** Paleta rotativa de 8 colores (RN-14, `TRAVELER_PALETTE` l. 5506). */
export const MEMBER_PALETTE = [
  '#22d3ee',
  '#fbbf24',
  '#10b981',
  '#f43f5e',
  '#84cc16',
  '#38bdf8',
  '#fb923c',
  '#ec4899',
] as const;

/** Color que le toca al integrante número `index` (0, 1, 2…) según la paleta (RN-14). */
export const paletteColor = (index: number): string =>
  MEMBER_PALETTE[((index % MEMBER_PALETTE.length) + MEMBER_PALETTE.length) % MEMBER_PALETTE.length];

/** Datos personales configurables (RN-11). Son PII de terceros (ADR-007). */
export const PERSONAL_FIELDS = [
  'birthDate',
  'document',
  'city',
  'country',
  'phone',
  'email',
] as const;
export type PersonalField = (typeof PERSONAL_FIELDS)[number];

/**
 * Datos personales del integrante, todos opcionales y sensibles (D-07, ADR-007). Un objeto vacío
 * significa que no hay datos. El respaldo JSON los excluye por defecto (`withoutPersonalData`).
 */
export interface PersonalData {
  readonly birthDate?: LocalDate;
  readonly document?: string;
  readonly city?: string;
  readonly country?: string;
  readonly phone?: string;
  readonly email?: string;
}

export type FieldRequirement = 'optional' | 'required';
/** «Datos solicitados»: obligatorio u opcional por campo (RN-11). El nombre siempre es obligatorio. */
export type MemberFieldsConfig = Readonly<Record<PersonalField, FieldRequirement>>;

export const DEFAULT_MEMBER_FIELDS_CONFIG: MemberFieldsConfig = {
  birthDate: 'optional',
  document: 'optional',
  city: 'optional',
  country: 'optional',
  phone: 'optional',
  email: 'optional',
};

/** Dónde vive el integrante: un origen del viaje, el destino (legacy `__dest__`) o ninguno. */
export const LIVES_AT_DESTINATION = 'destination';
export type Residence = OriginId | typeof LIVES_AT_DESTINATION | null;

/**
 * Itinerario propio. Las paradas se referencian **por id** (C11); el legacy guardaba nombres
 * (`joinCity`/`leaveCity`) y el migrador los resuelve contra la ruta de agenda.
 */
export interface MemberItinerary {
  readonly joinStopId: StopId | null;
  readonly leaveStopId: StopId | null;
  /** `null` = heredar del origen o avión (legacy `""`). */
  readonly arrivalMode: TransportMode | null;
  readonly departureMode: TransportMode | null;
  /** Texto libre del legacy (`returnTo`). */
  readonly returnTo: string;
}

export const EMPTY_ITINERARY: MemberItinerary = {
  joinStopId: null,
  leaveStopId: null,
  arrivalMode: null,
  departureMode: null,
  returnTo: '',
};

/** Integrante del viaje (entidad de `Trip`). No confundir con el Viajero (`TravelerProfile`). */
export interface Member {
  readonly id: MemberId;
  readonly legacyId?: LegacyId;
  readonly name: string;
  readonly role: MemberRole;
  readonly status: MemberStatus;
  readonly color: string;
  /** Enlace con el perfil del Viajero (legacy `viajeroId`, D-24). */
  readonly travelerProfileId: TravelerProfileId | null;
  readonly livesIn: Residence;
  readonly itinerary: MemberItinerary;
  readonly personalData: PersonalData;
}

/** Limpia los datos personales: recorta y quita los vacíos. */
export function cleanPersonalData(data: PersonalData): PersonalData {
  const out: Record<string, string> = {};
  for (const field of PERSONAL_FIELDS) {
    const value = data[field];
    const trimmed = typeof value === 'string' ? value.trim() : '';
    if (trimmed) out[field] = trimmed;
  }
  return out as PersonalData;
}

/** Valida nombre y datos obligatorios según la configuración (RN-11). */
export function validateMemberData(
  name: string,
  personalData: PersonalData,
  config: MemberFieldsConfig,
): Result<{ name: string; personalData: PersonalData }, DomainError> {
  const cleanName = cleanText(name);
  if (!cleanName)
    return err(domainError('MEMBER_NAME_REQUIRED', 'El nombre del integrante es obligatorio'));
  const data = cleanPersonalData(personalData);
  const missing = PERSONAL_FIELDS.find((field) => config[field] === 'required' && !data[field]);
  if (missing) {
    return err(domainError('MEMBER_FIELD_REQUIRED', `Falta el dato obligatorio: ${missing}`));
  }
  return ok({ name: cleanName, personalData: data });
}

/** Copia del integrante sin PII, para el respaldo sin datos personales (D-07). */
export const withoutPersonalData = (member: Member): Member => ({ ...member, personalData: {} });

/** Un integrante de baja no entra en nuevas asignaciones (D-16). */
export const isAssignable = (member: Pick<Member, 'status'>): boolean =>
  member.status !== 'inactive';
