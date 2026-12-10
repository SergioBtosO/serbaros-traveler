import type { Feature, Geometry } from 'geojson';
import { feature } from 'topojson-client';
import type { GeometryCollection, Topology } from 'topojson-specification';
import { MapImageRenderer } from '../../application/report-ports';
import type { ReportMap } from '../../application/trip-report-model';
import {
  buildMapSvg,
  EXPORT_THEME,
  MAP_HEIGHT,
  MAP_WIDTH,
  type AtlasCountry,
} from './map-image-svg';

/** Atlas autoalojado (el mismo que el Planificador; ADR-008 y ADR-016, sin CDN). */
const ATLAS_PATH = 'atlas/countries-110m.json';
/** Escala del PNG (legacy `canvas.width = w * 2`): 1600 × 900. */
const SCALE = 2;

type CountryProperties = { readonly name?: string } | null;

/** Países del TopoJSON con la misma clave que el Planificador (id ISO o nombre con `_`). */
export function atlasCountries(topology: Topology): AtlasCountry[] {
  const countries = topology.objects['countries'] as GeometryCollection<CountryProperties>;
  if (!countries) throw new Error('El atlas no tiene el objeto «countries».');
  return feature(topology, countries).features.flatMap((f) => {
    const name = f.properties?.name;
    if (!name) return [];
    const key = f.id != null ? String(f.id) : name.replace(/\s+/g, '_');
    return [{ key, feature: f as Feature<Geometry> }];
  });
}

export type AtlasLoader = () => Promise<readonly AtlasCountry[]>;

async function fetchAtlas(): Promise<readonly AtlasCountry[]> {
  const response = await fetch(new URL(ATLAS_PATH, document.baseURI));
  if (!response.ok) throw new Error(`Atlas no disponible (${response.status}).`);
  return atlasCountries((await response.json()) as Topology);
}

/** SVG → `<img>` (URL `blob:`, permitida por `img-src` de la CSP) → canvas ×2 → PNG. */
async function svgToPng(svg: SVGSVGElement): Promise<Blob | null> {
  const source = new XMLSerializer().serializeToString(svg);
  const url = URL.createObjectURL(new Blob([source], { type: 'image/svg+xml;charset=utf-8' }));
  try {
    const image = new Image();
    image.decoding = 'async';
    image.src = url;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = MAP_WIDTH * SCALE;
    canvas.height = MAP_HEIGHT * SCALE;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.fillStyle = EXPORT_THEME.background;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Adaptador de `MapImageRenderer` con D3 (ADR-004, INF-4): dibuja el mapa del informe en un SVG que
 * no se monta en la página y lo pasa a PNG de 1600 × 900 con el tema de exportación. El atlas se pide
 * una vez por sesión; si falla, se olvida para el siguiente intento. Errores → `null`.
 */
export class D3MapImageRenderer extends MapImageRenderer {
  private atlas: Promise<readonly AtlasCountry[]> | null = null;

  constructor(private readonly loadAtlas: AtlasLoader = fetchAtlas) {
    super();
  }

  async renderPng(map: ReportMap): Promise<Blob | null> {
    try {
      const countries = await (this.atlas ??= this.loadAtlas().catch((error: unknown) => {
        this.atlas = null;
        throw error;
      }));
      return await svgToPng(buildMapSvg(countries, map));
    } catch {
      return null;
    }
  }

  override async renderSvg(map: ReportMap): Promise<string | null> {
    try {
      const countries = await (this.atlas ??= this.loadAtlas().catch((error: unknown) => {
        this.atlas = null;
        throw error;
      }));
      return new XMLSerializer().serializeToString(buildMapSvg(countries, map));
    } catch {
      return null;
    }
  }
}
