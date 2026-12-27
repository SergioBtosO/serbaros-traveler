import { PAGE_TEXTS } from '@/shared/i18n/page.texts';

const PAGES = PAGE_TEXTS();

/** Entrada de navegación del shell. */
export interface NavItem {
  readonly path: string;
  readonly label: string;
  readonly icon: string;
  /** `true` si solo se marca activa con la ruta exacta (Inicio). */
  readonly exact?: boolean;
}

/** Navegación principal del dashboard (Notificaciones y Mi perfil van en los controles de cabecera). */
export const DASHBOARD_NAV: readonly NavItem[] = [
  { path: '/', label: PAGES.trips, icon: 'lucidePlane', exact: true },
  { path: '/finanzas', label: PAGES.finances, icon: 'lucideWallet' },
  { path: '/estadisticas', label: PAGES.statistics, icon: 'lucideChartColumn' },
];

/** Barra inferior en móvil: Viajes (Home), Finanzas, Estadísticas y Perfil. */
export const MOBILE_NAV: readonly NavItem[] = [
  { path: '/', label: PAGES.trips, icon: 'lucidePlane', exact: true },
  { path: '/finanzas', label: PAGES.finances, icon: 'lucideWallet' },
  { path: '/estadisticas', label: PAGES.statistics, icon: 'lucideChartColumn' },
  { path: '/perfil', label: PAGES.profile, icon: 'lucideUser' },
];

/** Fases del viaje (`#trip-phase-switcher` del legacy). Rutas relativas a /viajes/:tripId. */
export const TRIP_PHASES: readonly NavItem[] = [
  { path: 'planificador', label: PAGES.planner, icon: 'lucideMap' },
  { path: 'reservas', label: PAGES.bookings, icon: 'lucideTicket' },
  { path: 'agenda', label: PAGES.agenda, icon: 'lucideCalendarDays' },
  { path: 'balance', label: PAGES.balance, icon: 'lucideScale' },
];
