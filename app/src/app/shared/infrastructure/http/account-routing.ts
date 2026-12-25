import { InjectionToken, Injector, type Provider, type ProviderToken } from '@angular/core';
import { AccountTrips } from '@/shared/kernel/application/account-trips';
import { UploadedTrips, uploadedTripError } from '@/shared/kernel/application/uploaded-trips';
import { err } from '@/shared/kernel/domain/result';
import type { FeatureProviders, ProviderDecorator } from '../provider-decorator';

/** Clase o clase abstracta usada como token. */
type Token<T> = ProviderToken<T> & { readonly prototype: T; readonly name: string };
type Methods<T> = {
  readonly [K in keyof T as T[K] extends (...args: never[]) => unknown ? K : never]?: T[K];
};

export interface RouteContext<T> {
  readonly get: <D>(token: ProviderToken<D>) => D;
  /** La implementación del dispositivo. */
  readonly local: T;
}

export interface AccountRoute {
  readonly token: ProviderToken<unknown>;
  readonly kind: 'command' | 'port' | 'view';
  readonly build: (local: object, injector: Injector) => object;
}

interface RouteOptions<T> {
  /** Métodos que no van de un solo viaje (listas): sustituyen a los del dispositivo. */
  readonly across?: (context: RouteContext<T> & { readonly remote: Methods<T> }) => Methods<T>;
  /** No cambia el original de un viaje subido: borrarlo o duplicarlo. El resto de comandos se rechaza (`D-94`). */
  readonly keepsOriginal?: boolean;
}

/**
 * Elige en cada llamada quién la atiende, según dónde viva el viaje. El id del viaje es el primer
 * argumento o su `tripId`/`id`. Si un viaje de la cuenta llega a un método sin adaptador, **falla**: nunca
 * se guarda en el dispositivo algo que la persona cree tener en su cuenta.
 */
function byTrip<T extends object>(
  local: T,
  remote: Methods<T>,
  across: Methods<T>,
  accounts: AccountTrips,
  isReadOnly: (tripId: string) => boolean,
  name: string,
): T {
  return new Proxy(local, {
    get(target, property) {
      const own = Reflect.get(target, property, target);
      if (typeof own !== 'function') return own;
      return (...args: unknown[]) => {
        const special = Reflect.get(across, property) as ((...a: unknown[]) => unknown) | undefined;
        if (special) return special(...args);
        const tripId = tripIdOf(args[0]);
        if (!accounts.has(tripId)) {
          return isReadOnly(tripId)
            ? Promise.resolve(err(uploadedTripError()))
            : own.apply(target, args);
        }
        const adapter = Reflect.get(remote, property) as ((...a: unknown[]) => unknown) | undefined;
        if (!adapter) {
          return Promise.reject(new Error(`${name}.${String(property)} no llega a la cuenta`));
        }
        return adapter.apply(remote, args);
      };
    },
  });
}

function tripIdOf(argument: unknown): string {
  if (typeof argument === 'string') return argument;
  const { tripId, id } = (argument ?? {}) as { tripId?: string; id?: string };
  return tripId ?? id ?? '';
}

function route<T extends object>(
  kind: AccountRoute['kind'],
  token: Token<T>,
  make: (context: RouteContext<T>) => Methods<T>,
  options: RouteOptions<T> = {},
): AccountRoute {
  return {
    token,
    kind,
    build: (instance, injector) => {
      const context: RouteContext<T> = { get: (t) => injector.get(t), local: instance as T };
      const remote = make(context);
      const across = options.across?.({ ...context, remote }) ?? {};
      const uploads = injector.get(UploadedTrips, null);
      const isReadOnly = (tripId: string) =>
        kind === 'command' && !options.keepsOriginal && (uploads?.isReadOnly(tripId) ?? false);
      return byTrip(
        context.local,
        remote,
        across,
        injector.get(AccountTrips),
        isReadOnly,
        token.name,
      );
    },
  };
}

/** Caso de uso que escribe. */
export const commandRoute = <T extends { execute(...args: never[]): unknown }>(
  token: Token<T>,
  make: (context: RouteContext<T>) => T['execute'],
  options?: Pick<RouteOptions<T>, 'keepsOriginal'>,
): AccountRoute =>
  route<T>('command', token, (c) => ({ execute: make(c) }) as unknown as Methods<T>, options);

/** Puerto de lectura. Sus escrituras no tienen adaptador y fallan. */
export const portRoute = <T extends object>(
  token: Token<T>,
  make: (context: RouteContext<T>) => Methods<T>,
  options?: RouteOptions<T>,
): AccountRoute => route('port', token, make, options);

/** Consulta que en la cuenta necesita algo más que sus repositorios. */
export const viewRoute = <T extends { execute(...args: never[]): unknown }>(
  token: Token<T>,
  make: (context: RouteContext<T>) => T['execute'],
): AccountRoute => route<T>('view', token, (c) => ({ execute: make(c) }) as unknown as Methods<T>);

export interface FeatureAccount {
  /** Lo que solo usan los adaptadores de la feature. */
  readonly providers: readonly Provider[];
  readonly routes: readonly AccountRoute[];
  /** Consumidores que reciben la implementación del dispositivo, no la que elige por viaje. */
  readonly unrouted?: readonly ProviderToken<unknown>[];
}

interface TokenProvider {
  readonly provide: ProviderToken<unknown>;
  readonly deps?: readonly unknown[];
}
const isTokenProvider = (p: FeatureProviders[number]): p is TokenProvider & Provider =>
  typeof p === 'object' && p !== null && 'provide' in p;

/** Pone delante de cada proveedor con ruta el que elige entre el dispositivo y la cuenta. */
export function withAccount({
  providers,
  routes,
  unrouted = [],
}: FeatureAccount): ProviderDecorator {
  const routed = new Map(
    routes.map((r) => [r.token, { ...r, local: new InjectionToken<object>('dispositivo') }]),
  );
  const toLocal = (dep: unknown) => routed.get(dep as ProviderToken<unknown>)?.local ?? dep;
  return (original) => [
    ...providers,
    ...original.flatMap((provider): FeatureProviders => {
      if (!isTokenProvider(provider)) return [provider];
      const entry = routed.get(provider.provide);
      const local =
        provider.deps && unrouted.includes(provider.provide)
          ? { ...provider, deps: provider.deps.map(toLocal) }
          : provider;
      if (!entry) return [local as Provider];
      return [
        { ...local, provide: entry.local } as Provider,
        {
          provide: entry.token,
          useFactory: (instance: object, injector: Injector) => entry.build(instance, injector),
          deps: [entry.local, Injector],
        },
      ];
    }),
  ];
}
