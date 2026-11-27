import type { GroupType } from '../../domain/group';

/** Tipos de grupo (legacy `GROUP_TYPES`, l. 5453). */
export const GROUP_TYPE_LABELS: Readonly<Record<GroupType, string>> = {
  couple: 'Pareja',
  family: 'Familia',
  room: 'Habitación',
  friends: 'Amigos',
  group: 'Grupo',
};

export const people = (n: number): string => `${n} ${n === 1 ? 'persona' : 'personas'}`;
