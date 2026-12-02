import { makeEnvironmentProviders, type EnvironmentProviders } from '@angular/core';
import { AppUpdatePort } from './app-update.port';
import { SwUpdateAdapter } from './sw-update.adapter';

/** Registra el adaptador de actualizaciones de la PWA tras `AppUpdatePort`. */
export function provideAppUpdate(): EnvironmentProviders {
  return makeEnvironmentProviders([
    SwUpdateAdapter,
    { provide: AppUpdatePort, useExisting: SwUpdateAdapter },
  ]);
}
