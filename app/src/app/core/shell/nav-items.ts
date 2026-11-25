/** Entrada de navegación del shell. */
export interface NavItem {
  readonly path: string;
  readonly label: string;
  readonly icon: string;
  /** `true` si solo se marca activa con la ruta exacta (Inicio). */
  readonly exact?: boolean;
}

/** Navegación global del dashboard, como el aside del legacy (§3.1). */
export const DASHBOARD_NAV: readonly NavItem[] = [
  { path: '/', label: 'Inicio', icon: 'lucideHouse', exact: true },
  { path: '/viajes', label: 'Viajes', icon: 'lucidePlane' },
  { path: '/finanzas', label: 'Finanzas', icon: 'lucideWallet' },
  { path: '/estadisticas', label: 'Estadísticas', icon: 'lucideChartColumn' },
  { path: '/notificaciones', label: 'Notificaciones', icon: 'lucideBell' },
  { path: '/perfil', label: 'Mi perfil', icon: 'lucideUser' },
];

/** Barra inferior en móvil (`#app-bottom-nav` del legacy): Inicio, Viajes, Notificaciones y Perfil. */
export const MOBILE_NAV: readonly NavItem[] = [
  { path: '/', label: 'Inicio', icon: 'lucideHouse', exact: true },
  { path: '/viajes', label: 'Viajes', icon: 'lucidePlane' },
  { path: '/notificaciones', label: 'Notificaciones', icon: 'lucideBell' },
  { path: '/perfil', label: 'Perfil', icon: 'lucideUser' },
];

/** Fases del viaje (`#trip-phase-switcher` del legacy). Rutas relativas a /viajes/:tripId. */
export const TRIP_PHASES: readonly NavItem[] = [
  { path: 'planificador', label: 'Planificador', icon: 'lucideMap' },
  { path: 'reservas', label: 'Reservas', icon: 'lucideTicket' },
  { path: 'agenda', label: 'Agenda', icon: 'lucideCalendarDays' },
  { path: 'balance', label: 'Balance', icon: 'lucideScale' },
];
