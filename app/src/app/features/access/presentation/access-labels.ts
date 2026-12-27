import { ACCESS_ROLE_TEXTS } from './access.texts';
import type { TripRole } from '@/shared/kernel/domain/trip-permissions';
import type { AccessOption } from './access-choice-dialog.component';

const TEXTS = ACCESS_ROLE_TEXTS();

/** «Gestión del viaje»: lo que puede hacer cada cuenta (`D-136`). No es el «Tipo de integrante». */
export const ROLE_LABELS: Readonly<Record<TripRole, string>> = TEXTS.labels;

export const roleOption = (role: TripRole): AccessOption => ({
  value: role,
  label: ROLE_LABELS[role],
  hint: TEXTS.hints[role],
});

export const roleHint = (role: TripRole): string => TEXTS.hints[role];
