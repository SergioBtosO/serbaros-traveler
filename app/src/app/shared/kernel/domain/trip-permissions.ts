/** Rol de una cuenta en un viaje (`D-84`). No tiene que ver con `Member.role`, que no concede nada. */
export type TripRole = 'owner' | 'editor' | 'viewer';
export const TRIP_ROLES = ['owner', 'editor', 'viewer'] as const satisfies readonly TripRole[];

export type TripCapability =
  | 'trip.read'
  | 'trip.export'
  | 'trip.duplicate'
  | 'trip.define'
  | 'trip.budget-goal'
  | 'trip.people'
  | 'trip.origins'
  | 'personal-data.own'
  | 'personal-data.any'
  | 'activity.clear'
  | 'trip.delete'
  | 'membership.read'
  | 'membership.manage'
  | 'membership.link'
  | 'membership.leave'
  | 'plan.edit'
  | 'plan.agenda-route'
  | 'plan.my-view'
  | 'bookings.edit'
  | 'bookings.checklist'
  | 'bookings.gate'
  | 'agenda.edit'
  | 'money.record'
  | 'money.delete'
  | 'money.settle-fund'
  | 'money.rates';

const VIEWER: ReadonlySet<TripCapability> = new Set([
  'trip.read',
  'trip.export',
  'trip.duplicate',
  'personal-data.own',
  'membership.read',
  'membership.leave',
  'plan.my-view',
]);

/** Además de lo que puede un `viewer`. `own`: solo lo que registró esa cuenta. */
const EDITOR: Partial<Record<TripCapability, 'all' | 'own'>> = {
  'trip.budget-goal': 'all',
  'plan.edit': 'all',
  'bookings.edit': 'all',
  'bookings.checklist': 'all',
  'agenda.edit': 'all',
  'money.record': 'all',
  'money.delete': 'own',
};

/**
 * La matriz de `docs/architecture/backend/08-matriz-de-permisos.md`, §2, igual que `Permissions` en `api/`.
 * Una prueba la compara con el documento. Solo sirve para no ofrecer lo que la API va a rechazar.
 */
export function permissionScope(
  role: TripRole,
  capability: TripCapability,
): 'all' | 'own' | 'none' {
  if (role === 'owner' || VIEWER.has(capability)) return 'all';
  return (role === 'editor' && EDITOR[capability]) || 'none';
}
