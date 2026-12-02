/** Ruta pública del interruptor remoto (excluida de `ngsw-config.json`, ADR-015 / S07-plan). */
export const FEATURES_CONFIG_URL = '/config/features.json';
const FEATURES_TIMEOUT_MS = 2000;

export abstract class NominatimFeatureGate {
  abstract isEnabled(): Promise<boolean>;
}

/**
 * Consulta `/config/features.json` sin caché HTTP para poder desactivar Nominatim sin release (D-12).
 * Si el archivo no existe o hay fallo de red, no bloquea el intento (Nominatim fallará si no hay red).
 */
export class FetchNominatimFeatureGate extends NominatimFeatureGate {
  constructor(private readonly fetchFn: typeof fetch = (input, init) => fetch(input, init)) {
    super();
  }

  override async isEnabled(): Promise<boolean> {
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), FEATURES_TIMEOUT_MS);
    try {
      const res = await this.fetchFn(FEATURES_CONFIG_URL, {
        cache: 'no-store',
        credentials: 'omit',
        signal: abort.signal,
      });
      if (!res.ok) return true;
      const json = (await res.json()) as { nominatimEnabled?: unknown };
      return json.nominatimEnabled !== false;
    } catch {
      return true;
    } finally {
      clearTimeout(timer);
    }
  }
}
