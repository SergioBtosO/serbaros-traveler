import { type EnvironmentProviders, makeEnvironmentProviders } from '@angular/core';
import { Clock } from '@/shared/kernel/application/clock';
import { IdGenerator } from '@/shared/kernel/application/id-generator';
import { GetProfileQuery } from './application/get-profile.query';
import { GetThemeQuery } from './application/get-theme.query';
import { MarkNotificationsSeen } from './application/mark-notifications-seen.use-case';
import { RenameTraveler } from './application/rename-traveler.use-case';
import { RestoreTravelerProfile } from './application/restore-traveler-profile.use-case';
import { SignOut } from './application/sign-out.use-case';
import { StartAsTraveler } from './application/start-as-traveler.use-case';
import { TravelerProfileRepository } from './application/traveler-profile-repository';
import { SetTheme } from './application/set-theme.use-case';
import { ThemePreferenceStore } from './application/theme-preference-store';
import { DexieTravelerProfileRepository } from './infrastructure/dexie/dexie-traveler-profile-repository';
import { LocalStorageThemeStore } from './infrastructure/theme/local-storage-theme-store';
import { ProfileStore } from './presentation/profile.store';
import { ThemeStore } from './presentation/theme.store';

/**
 * La raíz (`app.ts`) crea ThemeStore desde el arranque. Se exporta aquí, junto a su composición, y no
 * solo en `ui.ts`: el barril de UI arrastraba al bundle inicial componentes del shell con
 * alert-dialog y CDK (ADR-023, S03 M1).
 */
export { ThemeStore };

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
    { provide: TravelerProfileRepository, useClass: DexieTravelerProfileRepository },
    {
      provide: GetProfileQuery,
      useFactory: (r: TravelerProfileRepository) => new GetProfileQuery(r),
      deps: [TravelerProfileRepository],
    },
    {
      provide: RestoreTravelerProfile,
      useFactory: (r: TravelerProfileRepository) => new RestoreTravelerProfile(r),
      deps: [TravelerProfileRepository],
    },
    {
      provide: StartAsTraveler,
      useFactory: (r: TravelerProfileRepository, ids: IdGenerator, clock: Clock) =>
        new StartAsTraveler(r, ids, clock),
      deps: [TravelerProfileRepository, IdGenerator, Clock],
    },
    {
      provide: RenameTraveler,
      useFactory: (r: TravelerProfileRepository) => new RenameTraveler(r),
      deps: [TravelerProfileRepository],
    },
    {
      provide: SignOut,
      useFactory: (r: TravelerProfileRepository) => new SignOut(r),
      deps: [TravelerProfileRepository],
    },
    {
      provide: MarkNotificationsSeen,
      useFactory: (r: TravelerProfileRepository) => new MarkNotificationsSeen(r),
      deps: [TravelerProfileRepository],
    },
    ProfileStore,
  ]);
}
