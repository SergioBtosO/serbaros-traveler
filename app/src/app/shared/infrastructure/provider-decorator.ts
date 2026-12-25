import type { EnvironmentProviders, Provider } from '@angular/core';

export type FeatureProviders = readonly (Provider | EnvironmentProviders)[];

/** Cambia la composición de una feature sin que ella sepa para qué (TV2-011: viajes de la cuenta). */
export type ProviderDecorator = (
  providers: FeatureProviders,
) => (Provider | EnvironmentProviders)[];

/** La composición de siempre: todo en el dispositivo. */
export const deviceOnly: ProviderDecorator = (providers) => [...providers];

/** Lo mismo sin inicializadores: una segunda composición no puede suscribirse otra vez a los eventos. */
export const onlyServices: ProviderDecorator = (providers) =>
  providers.filter((p) => typeof p === 'function' || Array.isArray(p) || 'provide' in p);
