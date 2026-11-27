import { normalizeForComparison } from '@/shared/kernel/domain/text';
import type { PlaceCandidate } from '../../application/geocoder';

/** Servicio público de OpenStreetMap (ADR-015). La CSP solo permite este origen (`connect-src`). */
export const NOMINATIM_SEARCH_URL = 'https://nominatim.openstreetmap.org/search';
/** Resultados por búsqueda (legacy `limit=6`, l. 7502). */
export const NOMINATIM_LIMIT = 6;
/** Política de uso de OSMF: como mucho una petición por segundo. */
export const NOMINATIM_MIN_INTERVAL_MS = 1000;
/** Tiempo máximo de espera de una búsqueda (ADR-015). */
export const NOMINATIM_TIMEOUT_MS = 10_000;
/** Búsquedas recordadas en memoria, para no repetir peticiones iguales. */
const CACHE_SIZE = 50;

export interface NominatimOptions {
  readonly fetch?: typeof fetch;
  readonly now?: () => number;
  readonly sleep?: (ms: number) => Promise<void>;
  readonly timeoutMs?: number;
}

type NominatimAddress = Partial<
  Record<'city' | 'town' | 'village' | 'municipality' | 'state' | 'country', unknown>
>;
interface NominatimItem {
  readonly lat?: unknown;
  readonly lon?: unknown;
  readonly name?: unknown;
  readonly address?: NominatimAddress;
}

const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

/** Convierte un resultado de Nominatim en lugar (legacy l. 7506–7516). Descarta los incompletos. */
export function toPlaceCandidate(item: NominatimItem, query: string): PlaceCandidate | null {
  const lat = Number(item.lat);
  const lon = Number(item.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180)
    return null;
  const address = item.address ?? {};
  const name =
    text(address.city) ||
    text(address.town) ||
    text(address.village) ||
    text(address.municipality) ||
    text(address.state) ||
    text(item.name) ||
    query.split(',')[0].trim();
  if (!name) return null;
  const country = text(address.country);
  return { name, countryNameEs: country, countryNameEn: country, point: { lat, lon } };
}

/**
 * Geocodificador en línea con Nominatim (ADR-015, D-12). Respeta la política de OSMF: una petición por
 * segundo como mucho (se encolan), resultados en español y sin autocompletar (solo se llama al pulsar
 * «Buscar»). Recuerda en memoria las últimas búsquedas. El navegador no deja fijar `User-Agent`: el
 * servicio identifica la app por el `Referer` (origen), que el navegador envía por defecto.
 */
export class NominatimGeocoder {
  private readonly fetchFn: typeof fetch;
  private readonly now: () => number;
  private readonly sleep: (ms: number) => Promise<void>;
  private readonly timeoutMs: number;
  private readonly cache = new Map<string, readonly PlaceCandidate[]>();
  private queue: Promise<unknown> = Promise.resolve();
  private lastRequestAt = Number.NEGATIVE_INFINITY;

  constructor(options: NominatimOptions = {}) {
    this.fetchFn = options.fetch ?? ((input, init) => fetch(input, init));
    this.now = options.now ?? (() => Date.now());
    this.sleep = options.sleep ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
    this.timeoutMs = options.timeoutMs ?? NOMINATIM_TIMEOUT_MS;
  }

  search(query: string): Promise<readonly PlaceCandidate[]> {
    const key = normalizeForComparison(query);
    const cached = this.cache.get(key);
    if (cached) return Promise.resolve(cached);
    const run = this.queue.then(() => this.request(query, key));
    this.queue = run.catch(() => undefined);
    return run;
  }

  private async request(query: string, key: string): Promise<readonly PlaceCandidate[]> {
    const cached = this.cache.get(key);
    if (cached) return cached;
    const wait = this.lastRequestAt + NOMINATIM_MIN_INTERVAL_MS - this.now();
    if (wait > 0) await this.sleep(wait);
    this.lastRequestAt = this.now();

    const params = new URLSearchParams({
      format: 'json',
      q: query,
      addressdetails: '1',
      limit: String(NOMINATIM_LIMIT),
      'accept-language': 'es',
    });
    // Si el servicio no responde a tiempo, se cancela la petición (ADR-015).
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), this.timeoutMs);
    let data: unknown;
    try {
      const response = await this.fetchFn(`${NOMINATIM_SEARCH_URL}?${params}`, {
        headers: { Accept: 'application/json' },
        credentials: 'omit',
        signal: abort.signal,
      });
      if (!response.ok) throw new Error(`Nominatim respondió ${response.status}`);
      data = await response.json();
    } finally {
      clearTimeout(timer);
    }
    if (!Array.isArray(data)) throw new Error('Respuesta de Nominatim no válida');
    const places = data
      .slice(0, NOMINATIM_LIMIT)
      .map((item: NominatimItem) => toPlaceCandidate(item, query))
      .filter((p): p is PlaceCandidate => p !== null);

    if (this.cache.size >= CACHE_SIZE) this.cache.delete(this.cache.keys().next().value!);
    this.cache.set(key, places);
    return places;
  }
}
