/**
 * Punto de entrada de UI de profile para el shell (DR-15). Solo exporta piezas de su presentation:
 * el shell no importa el interior de la feature.
 */
export { AccountBannerComponent } from './presentation/account-banner.component';
export { AccountStore } from './presentation/account.store';
export { LanguageSelectComponent } from './presentation/language-select.component';
export { LanguageSuggestionComponent } from './presentation/language-suggestion.component';
export { OtherCopyDialogComponent } from './presentation/other-copy-dialog.component';
export { ProfileStore } from './presentation/profile.store';
export { SignOutDialogComponent } from './presentation/sign-out-dialog.component';
export { ThemeStore } from './presentation/theme.store';
export { ThemeToggleComponent } from './presentation/theme-toggle.component';
export {
  ONBOARDING_FOR_INVITATION,
  requireTraveler,
  WELCOME_PATH,
} from './presentation/traveler.guards';
