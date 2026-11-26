import { InjectionToken } from '@angular/core';
import type { Feature, Geometry } from 'geojson';
import { feature } from 'topojson-client';
import type { GeometryCollection, Topology } from 'topojson-specification';

/** País del atlas listo para dibujar. */
export interface CountryShape {
  /** Clave estable (`CountryKey`): id ISO numérico del atlas o, si falta, el nombre con `_` (legacy l. 6581). */
  readonly key: string;
  readonly nameEn: string;
  readonly feature: Feature<Geometry>;
}

type CountryProperties = { readonly name?: string } | null;

/**
 * Convierte el TopoJSON de `world-atlas` (countries-110m) en países. Descarta los que no tienen
 * nombre, como el legacy (l. 6579); en la versión 2.0.2 no hay ninguno.
 */
export function toCountryShapes(topology: Topology): CountryShape[] {
  const countries = topology.objects['countries'] as GeometryCollection<CountryProperties>;
  if (!countries) throw new Error('El atlas no tiene el objeto «countries».');
  const collection = feature(topology, countries);
  return collection.features.flatMap((f) => {
    const name = f.properties?.name;
    if (!name) return [];
    const key = f.id != null ? String(f.id) : name.replace(/\s+/g, '_');
    return [{ key, nameEn: name, feature: f as Feature<Geometry> }];
  });
}

/** Ruta del atlas autoalojado (angular.json lo copia de `world-atlas`; ADR-008 y ADR-016, sin CDN). */
export const WORLD_ATLAS_PATH = 'atlas/countries-110m.json';

export type WorldAtlasLoader = () => Promise<readonly CountryShape[]>;

async function fetchWorldAtlas(): Promise<readonly CountryShape[]> {
  const response = await fetch(new URL(WORLD_ATLAS_PATH, document.baseURI));
  if (!response.ok) throw new Error(`Atlas no disponible (${response.status}).`);
  return toCountryShapes((await response.json()) as Topology);
}

/**
 * Carga del atlas, una vez por sesión: los montajes siguientes reutilizan la promesa. Si falla, se
 * olvida para que «Reintentar» vuelva a pedirlo.
 */
export const WORLD_ATLAS_LOADER = new InjectionToken<WorldAtlasLoader>('WORLD_ATLAS_LOADER', {
  providedIn: 'root',
  factory: () => {
    let cached: Promise<readonly CountryShape[]> | null = null;
    return () =>
      (cached ??= fetchWorldAtlas().catch((error: unknown) => {
        cached = null;
        throw error;
      }));
  },
});
