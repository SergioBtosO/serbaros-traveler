import { makeEnvironmentProviders, type EnvironmentProviders } from '@angular/core';
import { AppVersionPort } from '@/shared/kernel/application/app-version';
import { AppUpdatePort } from './app-update.port';
import { SwUpdateAdapter } from './sw-update.adapter';

/** Registra el adaptador de actualizaciones de la PWA tras `AppUpdatePort` y `AppVersionPort`. */
export function provideAppUpdate(): EnvironmentProviders {
  return makeEnvironmentProviders([
    SwUpdateAdapter,
    { provide: AppUpdatePort, useExisting: SwUpdateAdapter },
    { provide: AppVersionPort, useExisting: SwUpdateAdapter },
  ]);
}
