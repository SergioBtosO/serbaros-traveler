/**
 * Content-Security-Policy de V1 (ADR-016). Fuente única para el servidor de pruebas E2E
 * y para las cabeceras del hosting (pendiente de configurar en S07, release V1).
 * Verificado en S01 con Playwright contra el build de producción (e2e/smoke.spec.ts).
 */
export const CSP_DIRECTIVES = {
  'default-src': ["'self'"],
  'script-src': ["'self'"],
  // Verificación S01: Angular (estilos de componentes), @angular/cdk (overlay) y Zard inyectan <style>
  // y atributos style en tiempo de ejecución. Sin servidor que genere nonces por petición, hace falta
  // 'unsafe-inline' solo en estilos. script-src sigue en 'self' (inlineCritical desactivado en angular.json).
  'style-src': ["'self'", "'unsafe-inline'"],
  'img-src': ["'self'", 'blob:', 'data:'],
  'font-src': ["'self'"],
  // blob: (TV1-034): cuando un <img> con URL blob: de FileStorage no se puede decodificar, Chrome hace
  // una petición a esa URL que cuenta como connect-src. Solo abre las URLs blob: del propio origen.
  'connect-src': ["'self'", 'blob:', 'https://nominatim.openstreetmap.org'],
  'worker-src': ["'self'"],
  'manifest-src': ["'self'"],
  'object-src': ["'none'"],
  'base-uri': ["'self'"],
  'form-action': ["'self'"],
  'frame-ancestors': ["'none'"],
};

export const CSP = Object.entries(CSP_DIRECTIVES)
  .map(([k, v]) => `${k} ${v.join(' ')}`)
  .join('; ');
