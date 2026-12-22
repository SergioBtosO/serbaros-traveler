/**
 * Vocabulario de finance (arranque de S06). Solo tipos y listas cerradas, sin reglas: las reglas
 * (saldos, liquidación, fondo) son de la fase 2 (TV1-035, TV1-036).
 */

/** Categorías de gasto (legacy `EXPENSE_CATEGORIES`, L10206): las mismas que las partidas de bookings. */
export const EXPENSE_CATEGORIES = ['lodging', 'transport', 'activities', 'food', 'other'] as const;
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

/** Naturaleza del movimiento: gasto (por defecto) o ingreso / devolución. */
export const EXPENSE_DIRECTIONS = ['expense', 'income'] as const;
export type ExpenseDirection = (typeof EXPENSE_DIRECTIONS)[number];

/** Tipo de pago (RN-60): total o parcial. El importe pre-rellenado del total es el pendiente (D-13 R7). */
export const PAYMENT_TYPES = ['full', 'partial'] as const;
export type PaymentType = (typeof PAYMENT_TYPES)[number];

/** Medios de pago del legacy (`#register-payment-form`, L4595-4667). */
export const PAYMENT_METHODS = [
  'Transferencia',
  'Bizum / Nequi',
  'Efectivo',
  'Tarjeta',
  'Otro',
] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

/**
 * Estado de un aporte al fondo. El legacy no lo tiene (todos son `paid`). **D-51**: el reintegro de un
 * déficit adelantado fuera de la app se registra por defecto como aporte `pending`.
 */
export const CONTRIBUTION_STATUSES = ['paid', 'pending'] as const;
export type ContributionStatus = (typeof CONTRIBUTION_STATUSES)[number];

/** Modo de liquidación (RN-58/59): pagos simplificados (por defecto) o uno a uno. */
export const SETTLEMENT_MODES = ['simplified', 'pairwise'] as const;
export type SettlementMode = (typeof SETTLEMENT_MODES)[number];
