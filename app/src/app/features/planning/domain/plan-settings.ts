import type { Currency } from '@/shared/kernel/domain/currency';
import { domainError, type DomainError } from '@/shared/kernel/domain/domain-error';
import { err, ok, type Result } from '@/shared/kernel/domain/result';
import { isHexColor } from './painted-country';

/** Estilo de presupuesto (RN-33, RN-35): Mochilero, Estándar o Confort. */
export const BUDGET_TIERS = ['budget', 'mid', 'comfort'] as const;
export type BudgetTier = (typeof BUDGET_TIERS)[number];

/** Ajustes del presupuesto estimado (legacy `budgetTier`, `budgetCurrency`). */
export interface BudgetSettings {
  readonly tier: BudgetTier;
  /** Moneda en que se muestra el estimado; por defecto, la base del viaje. */
  readonly displayCurrency: Currency;
}

export const defaultBudgetSettings = (displayCurrency: Currency): BudgetSettings => ({
  tier: 'mid',
  displayCurrency,
});

export const isBudgetTier = (value: unknown): value is BudgetTier =>
  typeof value === 'string' && (BUDGET_TIERS as readonly string[]).includes(value);

export const CURVE_STYLES = ['arc', 'geodesic', 'straight'] as const;
export const DASH_STYLES = ['animated', 'dashed', 'dotted', 'solid'] as const;
export const ROUTE_COLOR_MODES = ['custom', 'transport', 'target'] as const;

/** Preferencia visual de las líneas de ruta (legacy `routeConfig` + `showRoutes`, l. 5479–5488). */
export interface RouteStyle {
  readonly curveStyle: (typeof CURVE_STYLES)[number];
  readonly dashStyle: (typeof DASH_STYLES)[number];
  /** > 0. */
  readonly width: number;
  /** 0–85. */
  readonly curvature: number;
  readonly colorMode: (typeof ROUTE_COLOR_MODES)[number];
  readonly color: string;
  /** 0–1. */
  readonly opacity: number;
  readonly showArrows: boolean;
  readonly showRoutes: boolean;
}

export const DEFAULT_ROUTE_STYLE: RouteStyle = {
  curveStyle: 'arc',
  dashStyle: 'animated',
  width: 2.2,
  curvature: 35,
  colorMode: 'custom',
  color: '#38bdf8',
  opacity: 0.9,
  showArrows: true,
  showRoutes: true,
};

const within = (value: number, min: number, max: number): boolean =>
  Number.isFinite(value) && value >= min && value <= max;

export function validateRouteStyle(style: RouteStyle): Result<RouteStyle, DomainError> {
  const valid =
    (CURVE_STYLES as readonly string[]).includes(style.curveStyle) &&
    (DASH_STYLES as readonly string[]).includes(style.dashStyle) &&
    (ROUTE_COLOR_MODES as readonly string[]).includes(style.colorMode) &&
    Number.isFinite(style.width) &&
    style.width > 0 &&
    within(style.curvature, 0, 85) &&
    within(style.opacity, 0, 1) &&
    isHexColor(style.color);
  return valid
    ? ok(style)
    : err(domainError('ROUTE_STYLE_INVALID', 'El estilo de las rutas no es válido'));
}
