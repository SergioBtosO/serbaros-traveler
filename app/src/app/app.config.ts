import { registerLocaleData } from '@angular/common';
import localeEnGb from '@angular/common/locales/en-GB';
import localeEs from '@angular/common/locales/es';
import {
  type ApplicationConfig,
  isDevMode,
  LOCALE_ID,
  provideBrowserGlobalErrorListeners,
} from '@angular/core';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { provideServiceWorker } from '@angular/service-worker';
import { provideZardI18n } from '@/shared/core/i18n';
import { provideZard } from '@/shared/core/provider/providezard';
import { activeLanguage, activeLocale } from '@/shared/i18n/language';
import { provideSharedInfrastructure } from '@/shared/infrastructure/shared-infrastructure.providers';
import { provideProfileFeature } from '@/features/profile/profile.providers';
import { provideAppUpdate } from './core/app-update/app-update.providers';
import { provideDeploymentEnvironment } from './core/environment/environment.providers';
import { routes } from './app.routes';

// Fechas y números de Angular y textos de Zard en el idioma de la página (ADR-028).
registerLocaleData(localeEs);
registerLocaleData(localeEnGb);

/**
 * Composición raíz (hexagonal-architecture §6): router, Zard, kernel y profile. Las features del shell
 * (trips, planning, reporting y notifications) se componen en `core/shell/shell.routes.ts`, diferidas
 * (ADR-023).
 */
export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes, withComponentInputBinding()),
    { provide: LOCALE_ID, useFactory: () => (activeLanguage() === 'en' ? 'en-GB' : 'es') },
    provideZard(),
    provideZardI18n(activeLocale()),
    provideSharedInfrastructure(),
    provideProfileFeature(),
    provideServiceWorker('ngsw-worker.js', {
      enabled: !isDevMode(),
      registrationStrategy: 'registerWhenStable:30000',
    }),
    provideAppUpdate(),
    provideDeploymentEnvironment(),
  ],
};
