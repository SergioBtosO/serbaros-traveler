import type { Member } from './member';

type WithStatus = Pick<Member, 'status'>;

/** Integrantes registrados: todos menos los de baja (D-16). Son quienes reparten el Balance (D-01). */
export const registeredMembers = <M extends WithStatus>(members: readonly M[]): M[] =>
  members.filter((m) => m.status !== 'inactive');

export const confirmedMembers = <M extends WithStatus>(members: readonly M[]): M[] =>
  members.filter((m) => m.status === 'confirmed');

/**
 * **HeadcountPolicy** (D-01): número único de personas efectivas en todo el producto. Confirmados; si
 * no hay, registrados; si no, el mínimo del viaje. Se aplica a todos los integrantes o, con D-18, a los
 * presentes en un tramo. Sustituye a los cuatro criterios del legacy (RN-36, RN-06).
 */
export function effectiveHeadcount(members: readonly WithStatus[], membersMin: number): number {
  const confirmed = confirmedMembers(members).length;
  if (confirmed > 0) return confirmed;
  const registered = registeredMembers(members).length;
  return registered > 0 ? registered : membersMin;
}

/** Personas entre las que reparte el Balance: los registrados (D-01). */
export const balanceHeadcount = (members: readonly WithStatus[]): number =>
  registeredMembers(members).length;
