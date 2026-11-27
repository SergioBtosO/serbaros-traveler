import type { Member } from './member';

type WithStatus = Pick<Member, 'status'>;

/** Integrantes registrados: todos menos los de baja (D-16). Son quienes reparten el Balance (D-01). */
export const registeredMembers = <M extends WithStatus>(members: readonly M[]): M[] =>
  members.filter((m) => m.status !== 'inactive');

export const confirmedMembers = <M extends WithStatus>(members: readonly M[]): M[] =>
  members.filter((m) => m.status === 'confirmed');

/** De dónde sale la cifra de personas efectivas: confirmados, registrados o el mínimo del viaje. */
export type HeadcountBasis = 'confirmed' | 'registered' | 'minimum';

export interface Headcount {
  readonly count: number;
  readonly basis: HeadcountBasis;
}

/**
 * **HeadcountPolicy** (D-01): número único de personas efectivas en todo el producto. Confirmados; si
 * no hay, registrados; si no, el mínimo del viaje. Se aplica a todos los integrantes o, con D-18, a los
 * presentes en un tramo. Sustituye a los cuatro criterios del legacy (RN-36, RN-06). Devuelve también
 * de dónde sale la cifra, para rotular «3 confirmados», «3 viajeros» o «mín. 2 pers.».
 */
export function headcountOf(members: readonly WithStatus[], membersMin: number): Headcount {
  const confirmed = confirmedMembers(members).length;
  if (confirmed > 0) return { count: confirmed, basis: 'confirmed' };
  const registered = registeredMembers(members).length;
  return registered > 0
    ? { count: registered, basis: 'registered' }
    : { count: membersMin, basis: 'minimum' };
}

/** La cifra de {@link headcountOf}. */
export const effectiveHeadcount = (members: readonly WithStatus[], membersMin: number): number =>
  headcountOf(members, membersMin).count;

/** Personas entre las que reparte el Balance: los registrados (D-01). */
export const balanceHeadcount = (members: readonly WithStatus[]): number =>
  registeredMembers(members).length;
