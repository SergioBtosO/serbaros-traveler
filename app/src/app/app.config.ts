import { registerLocaleData } from '@angular/common';
import localeEs from '@angular/common/locales/es';
import {
  type ApplicationConfig,
  LOCALE_ID,
  provideBrowserGlobalErrorListeners,
} from '@angular/core';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { provideZardI18n } from '@/shared/core/i18n';
import { provideZard } from '@/shared/core/provider/providezard';
import { provideSharedInfrastructure } from '@/shared/infrastructure/shared-infrastructure.providers';
import { provideNotificationsFeature } from '@/features/notifications/notifications.providers';
import { providePlanningFeature } from '@/features/planning/planning.providers';
import { provideProfileFeature } from '@/features/profile/profile.providers';
import { provideReportingFeature } from '@/features/reporting/reporting.providers';
import { provideTripsFeature } from '@/features/trips/trips.providers';
import { routes } from './app.routes';

// Idioma de la app: español (fechas, números y textos de Zard). Segunda opinión S01, O3.
registerLocaleData(localeEs);

/** Composición raíz (hexagonal-architecture §6): router, Zard, kernel y features. */
export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes, withComponentInputBinding()),
    { provide: LOCALE_ID, useValue: 'es' },
    provideZard(),
    provideZardI18n('es-ES'),
    provideSharedInfrastructure(),
    provideProfileFeature(),
    provideTripsFeature(),
    providePlanningFeature(),
    provideReportingFeature(),
    provideNotificationsFeature(),
  ],
};
