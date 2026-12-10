import { makeEnvironmentProviders, type EnvironmentProviders } from '@angular/core';
import { DeploymentEnvironmentPort } from './deployment-environment.port';
import { FetchDeploymentEnvironment } from './fetch-deployment-environment.adapter';

/** Registra el adaptador que lee `/config/environment.json` tras `DeploymentEnvironmentPort`. */
export function provideDeploymentEnvironment(): EnvironmentProviders {
  return makeEnvironmentProviders([
    { provide: DeploymentEnvironmentPort, useFactory: () => new FetchDeploymentEnvironment() },
  ]);
}
