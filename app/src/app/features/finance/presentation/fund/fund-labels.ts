import type { DomainError } from '@/shared/kernel/domain/domain-error';
import { formatAmount } from '@/shared/kernel/domain/money-format';
import type { Money } from '@/shared/kernel/domain/money';
import type { ContributionOrigin } from '../../domain/contribution';
import type { ExpenseCategory } from '../../domain/finance-vocabulary';

export const FUND_CATEGORY_LABELS: Readonly<Record<ExpenseCategory, string>> = {
  lodging: 'Alojamiento',
  transport: 'Transporte',
  activities: 'Actividades',
  food: 'Comida',
  other: 'Otros',
};

export const CONTRIBUTION_ORIGIN_LABELS: Readonly<Record<ContributionOrigin, string>> = {
  manual: 'Aporte',
  'deficit-share': 'Reintegro déficit',
  'deficit-advance': 'Cubre déficit',
};

const ERROR_MESSAGES: Readonly<Record<string, string>> = {
  TRIP_NOT_FOUND: 'Este viaje ya no existe.',
  FUND_MEMBER_NOT_FOUND: 'Ese integrante no pertenece al viaje.',
  FUND_MEMBER_INACTIVE: 'Un integrante de baja no puede hacer aportes nuevos.',
  FUND_CHANGED_ELSEWHERE:
    'El fondo cambió en otra pestaña o dispositivo. Se han recargado los datos.',
  FUND_NOT_PERSISTED: 'No se pudo guardar el fondo en este navegador.',
  CONTRIBUTION_AMOUNT_NOT_POSITIVE: 'El importe debe ser mayor que 0.',
  CONTRIBUTION_NOT_FOUND: 'Ese aporte ya no existe.',
  CONTRIBUTION_NOT_PENDING: 'Ese aporte ya figuraba como pagado.',
  FUND_NO_DEFICIT: 'El fondo no tiene déficit que reintegrar.',
  FUND_DEFICIT_NO_CONTRIBUTORS:
    'Nadie ha aportado: indica quién adelantó el dinero para cubrir el déficit.',
};

export function fundErrorMessage(error: DomainError): string {
  return ERROR_MESSAGES[error.code] ?? error.message;
}

export function formatFundMoney(money: Money): string {
  return formatAmount(money);
}
