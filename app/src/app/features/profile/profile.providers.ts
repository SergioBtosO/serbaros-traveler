import { type EnvironmentProviders, makeEnvironmentProviders } from '@angular/core';
import { GetThemeQuery } from './application/get-theme.query';
import { SetTheme } from './application/set-theme.use-case';
import { ThemePreferenceStore } from './application/theme-preference-store';
import { LocalStorageThemeStore } from './infrastructure/theme/local-storage-theme-store';
import { ThemeStore } from './presentation/theme.store';

/**
 * Composición DI de la feature profile (hexagonal-architecture §6):
 * puerto → adaptador, y casos de uso con `useFactory` y `deps` explícitos.
 */
export function provideProfileFeature(): EnvironmentProviders {
  return makeEnvironmentProviders([
    { provide: ThemePreferenceStore, useClass: LocalStorageThemeStore },
    {
      provide: GetThemeQuery,
      useFactory: (s: ThemePreferenceStore) => new GetThemeQuery(s),
      deps: [ThemePreferenceStore],
    },
    {
      provide: SetTheme,
      useFactory: (s: ThemePreferenceStore) => new SetTheme(s),
      deps: [ThemePreferenceStore],
    },
    ThemeStore,
  ]);
}
