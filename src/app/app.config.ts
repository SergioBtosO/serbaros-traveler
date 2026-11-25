import { type ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { provideZard } from '@/shared/core/provider/providezard';
import { provideSharedInfrastructure } from '@/shared/infrastructure/shared-infrastructure.providers';
import { provideProfileFeature } from '@/features/profile/profile.providers';
import { routes } from './app.routes';

/** Composición raíz (hexagonal-architecture §6): router, Zard, kernel y features. */
export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes, withComponentInputBinding()),
    provideZard(),
    provideSharedInfrastructure(),
    provideProfileFeature(),
  ],
};
