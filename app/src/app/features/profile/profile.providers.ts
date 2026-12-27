import { DOCUMENT } from '@angular/common';
import { AccountMarksTables } from '@/shared/infrastructure/db/profile-tables';
import { TravelerApi } from '@/shared/infrastructure/http/traveler-api';
import { AccountCopy } from '@/shared/kernel/application/account-copy';
import { AccountTrips } from '@/shared/kernel/application/account-trips';
import {
  AccountGateway,
  AccountMarkStore,
  AccountNavigator,
  AccountSwitch,
} from './application/account-ports';
import { AccountSession } from './application/account-session';
import { BrowserAccountNavigator } from './infrastructure/account/browser-account-navigator';
import { FetchAccountSwitch } from './infrastructure/account/fetch-account-switch';
import { DexieAccountMarkStore } from './infrastructure/dexie/dexie-account-mark-store';
import { FetchLanguageSwitch } from './infrastructure/language/fetch-language-switch';
import { LocalStorageLanguageStore } from './infrastructure/language/local-storage-language-store';
import { HttpAccountGateway } from './infrastructure/http/http-account-gateway';
import { AccountStore } from './presentation/account.store';
import { type EnvironmentProviders, makeEnvironmentProviders } from '@angular/core';
import { Clock } from '@/shared/kernel/application/clock';
import { IdGenerator } from '@/shared/kernel/application/id-generator';
import { GetProfileQuery } from './application/get-profile.query';
import { GetThemeQuery } from './application/get-theme.query';
import { MarkNotificationsSeen } from './application/mark-notifications-seen.use-case';
import { RestoreTravelerProfile } from './application/restore-traveler-profile.use-case';
import { SignOut } from './application/sign-out.use-case';
import { StartAsTraveler } from './application/start-as-traveler.use-case';
import { TravelerProfileRepository } from './application/traveler-profile-repository';
import { SetTheme } from './application/set-theme.use-case';
import { ThemePreferenceStore } from './application/theme-preference-store';
import { LanguagePreferenceStore, LanguageSwitch } from './application/language-ports';
import { LanguageSettings } from './application/language-settings';
import { DexieTravelerProfileRepository } from './infrastructure/dexie/dexie-traveler-profile-repository';
import { LocalStorageThemeStore } from './infrastructure/theme/local-storage-theme-store';
import { LanguageStore } from './presentation/language.store';
import { ProfileStore } from './presentation/profile.store';
import { ThemeStore } from './presentation/theme.store';

/**
 * La raíz (`app.ts`) crea ThemeStore y LanguageStore desde el arranque. Se exportan aquí, junto a su
 * composición, y no solo en `ui.ts`: el barril de UI arrastraba al bundle inicial componentes del shell con
 * alert-dialog y CDK (ADR-023, S03 M1).
 */
export { LanguageStore, ThemeStore };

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
    { provide: LanguagePreferenceStore, useClass: LocalStorageLanguageStore },
    { provide: LanguageSwitch, useFactory: () => new FetchLanguageSwitch() },
    {
      provide: LanguageSettings,
      useFactory: (p: LanguagePreferenceStore, s: LanguageSwitch) => new LanguageSettings(p, s),
      deps: [LanguagePreferenceStore, LanguageSwitch],
    },
    LanguageStore,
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
    // RenameTraveler no se provee en la raíz: solo el shell lo compone, con el renombrador de trips
    // (provideProfileShellIntegration, RN-65). Así nadie puede renombrar sin propagar (S04, M1).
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
    // Sesión con cuenta (TV2-020). En la raíz: los guards la necesitan antes de cargar el shell.
    { provide: AccountGateway, useFactory: () => new HttpAccountGateway(new TravelerApi()) },
    {
      provide: AccountMarkStore,
      useFactory: (tables: AccountMarksTables) => new DexieAccountMarkStore(tables),
      deps: [AccountMarksTables],
    },
    { provide: AccountSwitch, useFactory: () => new FetchAccountSwitch() },
    {
      provide: AccountNavigator,
      useFactory: (document: Document) => new BrowserAccountNavigator(document.defaultView!),
      deps: [DOCUMENT],
    },
    {
      provide: AccountSession,
      useFactory: (
        gateway: AccountGateway,
        marks: AccountMarkStore,
        accountSwitch: AccountSwitch,
        navigator: AccountNavigator,
        copy: AccountCopy,
      ) => new AccountSession(gateway, marks, accountSwitch, navigator, copy),
      deps: [AccountGateway, AccountMarkStore, AccountSwitch, AccountNavigator, AccountCopy],
    },
    { provide: AccountTrips, useExisting: AccountSession },
    AccountStore,
  ]);
}
