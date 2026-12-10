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
  { path: '/', label: 'Viajes', icon: 'lucidePlane', exact: true },
  { path: '/finanzas', label: 'Finanzas', icon: 'lucideWallet' },
  { path: '/estadisticas', label: 'Estadísticas', icon: 'lucideChartColumn' },
];

/** Barra inferior en móvil: Viajes (Home), Finanzas, Estadísticas y Perfil. */
export const MOBILE_NAV: readonly NavItem[] = [
  { path: '/', label: 'Viajes', icon: 'lucidePlane', exact: true },
  { path: '/finanzas', label: 'Finanzas', icon: 'lucideWallet' },
  { path: '/estadisticas', label: 'Estadísticas', icon: 'lucideChartColumn' },
  { path: '/perfil', label: 'Perfil', icon: 'lucideUser' },
];

/** Fases del viaje (`#trip-phase-switcher` del legacy). Rutas relativas a /viajes/:tripId. */
export const TRIP_PHASES: readonly NavItem[] = [
  { path: 'planificador', label: 'Planificador', icon: 'lucideMap' },
  { path: 'reservas', label: 'Reservas', icon: 'lucideTicket' },
  { path: 'agenda', label: 'Agenda', icon: 'lucideCalendarDays' },
  { path: 'balance', label: 'Balance', icon: 'lucideScale' },
];
