import { domainError, type DomainError } from '@/shared/kernel/domain/domain-error';
import { newMetadata, type EntityMetadata } from '@/shared/kernel/domain/entity-metadata';
import type { TripId } from '@/shared/kernel/domain/ids';
import { err, ok, type Result } from '@/shared/kernel/domain/result';
import { cleanText } from '@/shared/kernel/domain/text';
import type { Instant } from '@/shared/kernel/domain/time';

/** Los tres requisitos de la puerta (legacy `data-approve-check`, l. 3047-3085). */
export const GATE_CHECKS = ['routeApproved', 'budgetApproved', 'membersConfirmed'] as const;
export type GateCheck = (typeof GATE_CHECKS)[number];

/** Tarea del checklist del viaje (legacy `booking.checklist[]`, l. 5538). */
export interface ChecklistTask {
  readonly id: string;
  readonly text: string;
  readonly done: boolean;
}

export const CHECKLIST_TASK_MAX = 120;

/** Las 4 tareas por defecto del legacy (l. 5538-5543). */
export const DEFAULT_CHECKLIST: readonly ChecklistTask[] = [
  { id: 'chk_1', text: 'Verificar vigencia de pasaportes y visados', done: false },
  { id: 'chk_2', text: 'Contratar seguro médico de viaje', done: false },
  { id: 'chk_3', text: 'Activar eSIM / roaming internacional', done: false },
  { id: 'chk_4', text: 'Confirmar equipaje permitido en vuelos y trenes', done: false },
];

/**
 * Traza del consumo del payload legacy de reservas (ADR-005, B1): el `MigrationRecord` propio de
 * bookings. Va en la puerta porque bookings solo escribe sus tablas (DR-13c).
 */
export interface BookingLegacyImport {
  readonly sourceKey: 'localStorage#booking-v1';
  readonly checksum: string;
  readonly items: number;
  readonly at: Instant;
}

/**
 * Puerta de aprobación de Reservas (raíz simple, una por viaje, domain-model §4.3). Tres checks,
 * `approved` y el checklist.
 */
export interface BookingGate {
  readonly tripId: TripId;
  readonly routeApproved: boolean;
  readonly budgetApproved: boolean;
  readonly membersConfirmed: boolean;
  readonly approved: boolean;
  readonly checklist: readonly ChecklistTask[];
  readonly legacyImport: BookingLegacyImport | null;
  readonly meta: EntityMetadata;
}

export function newBookingGate(tripId: TripId, at: Instant): BookingGate {
  return {
    tripId,
    routeApproved: false,
    budgetApproved: false,
    membersConfirmed: false,
    approved: false,
    checklist: DEFAULT_CHECKLIST,
    legacyImport: null,
    meta: newMetadata(at),
  };
}

/** Marca o desmarca un requisito (legacy: cada check alterna su bandera, l. 11300). */
export const setGateCheck = (gate: BookingGate, check: GateCheck, value: boolean): BookingGate => ({
  ...gate,
  [check]: value,
});

/** Requisitos sin marcar, en orden: el diálogo de D-42 los enumera. */
export const missingChecks = (gate: BookingGate): readonly GateCheck[] =>
  GATE_CHECKS.filter((check) => !gate[check]);

/**
 * Aprueba la puerta (RN-38, **D-42**): no exige 3/3 (la presentación confirma antes indicando qué
 * falta) y, como el legacy, marca los tres requisitos.
 */
export const approveGate = (gate: BookingGate): BookingGate => ({
  ...gate,
  routeApproved: true,
  budgetApproved: true,
  membersConfirmed: true,
  approved: true,
});

/** «Ver estado de aprobación» (RN-46): vuelve a la puerta sin borrar checks, checklist ni partidas. */
export const reopenGate = (gate: BookingGate): BookingGate => ({ ...gate, approved: false });

/**
 * La ruta de agenda cambió (RN-24/25, **D-43**): solo `routeApproved = false`. Se conservan `approved`,
 * el resto de checks, el checklist y las partidas.
 */
export const invalidateRoute = (gate: BookingGate): BookingGate =>
  gate.routeApproved ? { ...gate, routeApproved: false } : gate;

export function addChecklistTask(
  gate: BookingGate,
  id: string,
  text: string,
): Result<BookingGate, DomainError> {
  const clean = cleanText(text);
  if (!clean) return err(domainError('CHECKLIST_TASK_EMPTY', 'Escribe la tarea'));
  if (clean.length > CHECKLIST_TASK_MAX) {
    return err(domainError('CHECKLIST_TASK_TOO_LONG', `Máximo ${CHECKLIST_TASK_MAX} caracteres`));
  }
  return ok({ ...gate, checklist: [...gate.checklist, { id, text: clean, done: false }] });
}

export const toggleChecklistTask = (gate: BookingGate, id: string): BookingGate => ({
  ...gate,
  checklist: gate.checklist.map((t) => (t.id === id ? { ...t, done: !t.done } : t)),
});

export const removeChecklistTask = (gate: BookingGate, id: string): BookingGate => ({
  ...gate,
  checklist: gate.checklist.filter((t) => t.id !== id),
});
