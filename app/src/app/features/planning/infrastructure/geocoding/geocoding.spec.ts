import { SearchPlacesQuery } from '../../application/search-places.query';
import type { Geocoder, PlaceCandidate } from '../../application/geocoder';
import type { GeocodingCache } from '../../application/geocoding-cache';
import { CompositeGeocoder, nominatimCacheKey } from './composite-geocoder';
import { FetchNominatimFeatureGate, type NominatimFeatureGate } from './nominatim-feature-gate';
import {
  NOMINATIM_LIMIT,
  NOMINATIM_MIN_INTERVAL_MS,
  NominatimGeocoder,
  toPlaceCandidate,
} from './nominatim-geocoder';
import { POPULAR_CITIES } from './popular-cities';
import { POPULAR_LIMIT, searchPopularCities } from './popular-cities-geocoder';

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const PARIS_ITEM = {
  lat: '48.8566',
  lon: '2.3522',
  name: 'París',
  address: { city: 'París', country: 'Francia' },
};

describe('Ciudades populares (TV1-027)', () => {
  it('son las 91 del legacy, con coordenadas válidas y país en español', () => {
    expect(POPULAR_CITIES).toHaveLength(91);
    for (const c of POPULAR_CITIES) {
      expect(Math.abs(c.point.lat)).toBeLessThanOrEqual(90);
      expect(Math.abs(c.point.lon)).toBeLessThanOrEqual(180);
      expect(c.countryNameEs).not.toBe('');
    }
  });

  it('busca sin tildes por ciudad o país, con 8 sugerencias como mucho', () => {
    expect(searchPopularCities('bogota').map((c) => c.name)).toContain('Bogotá');
    expect(searchPopularCities('ESPAÑA').every((c) => c.countryNameEs === 'España')).toBe(true);
    expect(searchPopularCities('a').length).toBeLessThanOrEqual(POPULAR_LIMIT);
    expect(searchPopularCities('   ')).toEqual([]);
  });
});

describe('NominatimGeocoder (ADR-015)', () => {
  it('pide en español, con addressdetails y límite 6, y convierte los resultados', async () => {
    const urls: string[] = [];
    const geocoder = new NominatimGeocoder({
      fetch: async (input) => {
        urls.push(String(input));
        return jsonResponse([PARIS_ITEM, { lat: 'x', lon: '1' }]);
      },
    });
    const places = await geocoder.search('París');
    const url = new URL(urls[0]);
    expect(url.origin + url.pathname).toBe('https://nominatim.openstreetmap.org/search');
    expect(url.searchParams.get('accept-language')).toBe('es');
    expect(url.searchParams.get('limit')).toBe(String(NOMINATIM_LIMIT));
    expect(url.searchParams.get('addressdetails')).toBe('1');
    expect(places).toEqual([
      {
        name: 'París',
        countryNameEs: 'Francia',
        countryNameEn: 'Francia',
        point: { lat: 48.8566, lon: 2.3522 },
      },
    ]);
  });

  it('espera 1 s entre peticiones y recuerda las búsquedas repetidas', async () => {
    let now = 0;
    const waits: number[] = [];
    const fetchFn = vi.fn(async () => jsonResponse([PARIS_ITEM]));
    const geocoder = new NominatimGeocoder({
      fetch: fetchFn,
      now: () => now,
      sleep: async (ms) => {
        waits.push(ms);
        now += ms;
      },
    });
    await geocoder.search('París');
    now += 200;
    await Promise.all([geocoder.search('Lyon'), geocoder.search('paris')]);
    expect(fetchFn).toHaveBeenCalledTimes(2);
    expect(waits).toEqual([NOMINATIM_MIN_INTERVAL_MS - 200]);
  });

  it('cancela la petición si el servicio no responde a tiempo', async () => {
    const geocoder = new NominatimGeocoder({
      timeoutMs: 5,
      fetch: (_input, init) =>
        new Promise<Response>((_resolve, reject) =>
          init?.signal?.addEventListener('abort', () =>
            reject(new DOMException('Cancelada', 'AbortError')),
          ),
        ),
    });
    await expect(geocoder.search('lenta')).rejects.toThrow('Cancelada');
  });

  it('lanza si el servicio falla o responde algo que no es una lista', async () => {
    const down = new NominatimGeocoder({ fetch: async () => jsonResponse({}, 503) });
    await expect(down.search('x')).rejects.toThrow();
    const odd = new NominatimGeocoder({ fetch: async () => jsonResponse({ error: 'x' }) });
    await expect(odd.search('y')).rejects.toThrow();
  });

  it('toma el nombre de ciudad, pueblo, municipio o región, y descarta coordenadas imposibles', () => {
    expect(toPlaceCandidate({ lat: '1', lon: '2', address: { village: 'Aldea' } }, 'q')?.name).toBe(
      'Aldea',
    );
    expect(toPlaceCandidate({ lat: '1', lon: '2' }, 'Sitio, País')?.name).toBe('Sitio');
    expect(toPlaceCandidate({ lat: '95', lon: '2', name: 'Polo' }, 'q')).toBeNull();
  });
});

describe('CompositeGeocoder y SearchPlacesQuery', () => {
  it('«popular» no usa la red; «world» va a Nominatim', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(jsonResponse([PARIS_ITEM]));
    const geocoder = new CompositeGeocoder();
    expect((await geocoder.search('Madrid', 'popular')).map((c) => c.name)).toEqual(['Madrid']);
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(await geocoder.search('París', 'world')).toHaveLength(1);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    fetchSpy.mockRestore();
  });

  it('SearchPlacesQuery ignora la búsqueda vacía y traduce el fallo del servicio', async () => {
    const failing: Geocoder = { search: () => Promise.reject(new Error('sin red')) };
    const query = new SearchPlacesQuery(failing);
    expect(await query.execute('   ', 'world')).toEqual({ ok: true, value: [] });
    const result = await query.execute('París', 'world');
    expect(!result.ok && result.error.code).toBe('GEOCODER_UNAVAILABLE');
  });

  it('usa caché persistente antes de consultar Nominatim y respeta el kill switch', async () => {
    const store = new Map<string, readonly PlaceCandidate[]>();
    const cache: GeocodingCache = {
      get: async (k) => store.get(k) ?? null,
      set: async (k, v) => {
        store.set(k, v);
      },
    };
    let enabled = true;
    const gate: NominatimFeatureGate = { isEnabled: async () => enabled };
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(jsonResponse([PARIS_ITEM]));

    const geocoder = new CompositeGeocoder(cache, gate);
    expect(await geocoder.search('París', 'world')).toHaveLength(1);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(store.has(nominatimCacheKey('paris'))).toBe(true);

    // Con hit en caché no toca red aunque el kill switch esté apagado.
    expect(await geocoder.search('PARIS', 'world')).toHaveLength(1);
    expect(fetchSpy).toHaveBeenCalledTimes(1);

    // Miss con kill switch apagado bloquea la petición a Nominatim.
    enabled = false;
    await expect(geocoder.search('Kioto', 'world')).rejects.toThrow('NOMINATIM_DISABLED');
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    fetchSpy.mockRestore();
  });

  it('FetchNominatimFeatureGate lee nominatimEnabled y degrada a true si falla', async () => {
    const disabled = new FetchNominatimFeatureGate(async () =>
      jsonResponse({ nominatimEnabled: false }),
    );
    await expect(disabled.isEnabled()).resolves.toBe(false);

    const enabled = new FetchNominatimFeatureGate(async () =>
      jsonResponse({ nominatimEnabled: true }),
    );
    await expect(enabled.isEnabled()).resolves.toBe(true);

    const offline = new FetchNominatimFeatureGate(async () => {
      throw new Error('offline');
    });
    await expect(offline.isEnabled()).resolves.toBe(true);
  });
});
