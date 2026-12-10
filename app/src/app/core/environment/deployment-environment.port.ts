/** Entorno de despliegue en Coolify (`deploy/coolify/`, build arg `APP_ENV`). */
export type DeploymentEnvironment = 'production' | 'staging' | 'development';

/**
 * Puerto de `core/` para saber en qué entorno se está ejecutando la app y avisar en los que no son
 * production. Es solo presentación: ninguna regla de negocio depende de él.
 */
export abstract class DeploymentEnvironmentPort {
  /** Nunca falla: ante cualquier duda devuelve `production` (sin aviso). */
  abstract read(): Promise<DeploymentEnvironment>;
}
