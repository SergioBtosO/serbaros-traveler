/** Navegación placeholder de S01. Las vistas reales llegan a partir de S02. */
export interface NavItem {
  readonly path: string;
  readonly label: string;
  readonly icon: string;
}

export const NAV_ITEMS: readonly NavItem[] = [
  { path: 'inicio', label: 'Inicio', icon: 'lucideHouse' },
  { path: 'planner', label: 'Planner', icon: 'lucideMap' },
  { path: 'reservas', label: 'Reservas', icon: 'lucideTicket' },
  { path: 'agenda', label: 'Agenda', icon: 'lucideCalendarDays' },
  { path: 'balance', label: 'Balance', icon: 'lucideWallet' },
  { path: 'perfil', label: 'Perfil', icon: 'lucideUser' },
];
