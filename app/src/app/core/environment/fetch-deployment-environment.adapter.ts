import {
  DeploymentEnvironmentPort,
  type DeploymentEnvironment,
} from './deployment-environment.port';

/**
 * `public/config/environment.json` trae `production` por defecto y el Dockerfile de Coolify lo
 * sobrescribe según `APP_ENV`. nginx lo sirve sin caché y el Service Worker no lo precachea: lo pide
 * a la red primero y guarda la última copia solo para usarla sin conexión (dataGroup en
 * `ngsw-config.json`). Así cada entorno lee el suyo y no hay 404 ni 504 en la consola.
 */
export const ENVIRONMENT_CONFIG_URL = '/config/environment.json';
const ENVIRONMENT_TIMEOUT_MS = 2000;
const KNOWN: readonly DeploymentEnvironment[] = ['production', 'staging', 'development'];

/**
 * Lee `/config/environment.json` sin caché HTTP. Si no existe (en local, en los E2E o en otro hosting),
 * no hay red o el valor no es válido, devuelve `production`: así nunca aparece un aviso por error.
 */
export class FetchDeploymentEnvironment extends DeploymentEnvironmentPort {
  constructor(private readonly fetchFn: typeof fetch = (input, init) => fetch(input, init)) {
    super();
  }

  override async read(): Promise<DeploymentEnvironment> {
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), ENVIRONMENT_TIMEOUT_MS);
    try {
      const res = await this.fetchFn(ENVIRONMENT_CONFIG_URL, {
        cache: 'no-store',
        credentials: 'omit',
        signal: abort.signal,
      });
      if (!res.ok) return 'production';
      const json = (await res.json()) as { environment?: unknown };
      const value = json.environment;
      return KNOWN.find((env) => env === value) ?? 'production';
    } catch {
      return 'production';
    } finally {
      clearTimeout(timer);
    }
  }
}
