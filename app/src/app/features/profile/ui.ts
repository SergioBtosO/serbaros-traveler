/**
 * Punto de entrada de UI de profile para el shell (DR-15). Solo exporta piezas de su presentation:
 * el shell no importa el interior de la feature.
 */
export { ProfileStore } from './presentation/profile.store';
export { SignOutDialogComponent } from './presentation/sign-out-dialog.component';
export { ThemeStore } from './presentation/theme.store';
export { ThemeToggleComponent } from './presentation/theme-toggle.component';
export { requireTraveler, WELCOME_PATH } from './presentation/traveler.guards';
