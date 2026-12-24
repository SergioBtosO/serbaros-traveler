import type { TripRole } from '@/shared/kernel/domain/trip-permissions';
import type { AccessOption } from './access-choice-dialog.component';

/** «Gestión del viaje»: lo que puede hacer cada cuenta (`D-136`). No es el «Tipo de integrante». */
export const ROLE_LABELS: Readonly<Record<TripRole, string>> = {
  owner: 'Administra',
  editor: 'Colabora',
  viewer: 'Consulta',
};

const ROLE_HINTS: Readonly<Record<TripRole, string>> = {
  owner:
    'Decide todo: el viaje, los integrantes, las cuentas y quién entra. Ve los datos personales.',
  editor: 'Cambia rutas, reservas, agenda y gastos. No ve los datos personales de los demás.',
  viewer: 'Lo ve todo menos los datos personales de los demás, y no cambia nada del viaje.',
};

export const roleOption = (role: TripRole): AccessOption => ({
  value: role,
  label: ROLE_LABELS[role],
  hint: ROLE_HINTS[role],
});

export const roleHint = (role: TripRole): string => ROLE_HINTS[role];
