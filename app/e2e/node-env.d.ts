/**
 * Tipo mínimo de `process` para typecheck de playwright.config.ts sin instalar @types/node:
 * la configuración solo lee variables de entorno.
 */
declare const process: { env: Record<string, string | undefined> };
