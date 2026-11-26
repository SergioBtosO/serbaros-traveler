import type { GroupId, LegacyId, MemberId } from '@/shared/kernel/domain/ids';

/**
 * Tipos de grupo personalizado (RN-19, `GROUP_TYPES` l. 5453). Etiquetas del legacy: `couple` Pareja,
 * `family` Familia, `room` Habitación, `friends` Amigos, `group` Grupo (el tipo por defecto).
 */
export const GROUP_TYPES = ['couple', 'family', 'room', 'friends', 'group'] as const;
export type GroupType = (typeof GROUP_TYPES)[number];
export const DEFAULT_GROUP_TYPE: GroupType = 'group';

/**
 * Grupo personalizado (legacy `booking.subgroups`). Invariantes (RN-19): nombre no vacío, al menos un
 * integrante existente, al menos un tipo, y ningún otro grupo con el mismo conjunto de personas.
 * Los grupos por origen no se guardan: los deriva `autoOriginGroups`.
 */
export interface Group {
  readonly id: GroupId;
  readonly legacyId?: LegacyId;
  readonly name: string;
  readonly types: readonly GroupType[];
  readonly memberIds: readonly MemberId[];
}

/** Mismo conjunto de personas, sin importar el orden (legacy `sameIdSet`, l. 13559). */
export function sameMemberSet(a: readonly MemberId[], b: readonly MemberId[]): boolean {
  if (a.length !== b.length) return false;
  const set = new Set(a);
  return b.every((id) => set.has(id));
}

/** Unión de tipos conservando el orden de aparición. */
export const mergeGroupTypes = (a: readonly GroupType[], b: readonly GroupType[]): GroupType[] => [
  ...new Set([...a, ...b]),
];
