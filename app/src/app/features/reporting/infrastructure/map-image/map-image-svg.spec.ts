import { buildMapSvg, MAP_HEIGHT, MAP_WIDTH, watermarkText } from './map-image-svg';

describe('buildMapSvg (TV1-037, INF-4, ADR-004)', () => {
  it('genera SVG con tamaño lógico 800×450, texto escapado y marca de agua', () => {
    const svg = buildMapSvg([], {
      paintedCountries: new Map(),
      stops: [
        { label: '<script>Madrid</script>', lat: 40.4168, lon: -3.7038 },
        { label: 'Valencia', lat: 39.4699, lon: -0.3763 },
      ],
      legs: [
        {
          from: { lat: 40.4168, lon: -3.7038 },
          to: { lat: 39.4699, lon: -0.3763 },
          mode: 'train',
        },
      ],
      routeColor: '#38bdf8',
      stats: { countries: 2, totalCountries: 177, cities: 2, distanceKm: 302 },
    });

    expect(svg.getAttribute('width')).toBe(String(MAP_WIDTH));
    expect(svg.getAttribute('height')).toBe(String(MAP_HEIGHT));
    expect(svg.outerHTML).toContain('&lt;script&gt;Madrid&lt;/script&gt;');
    expect(svg.outerHTML).not.toContain('<script>Madrid');
    expect(watermarkText({ countries: 2, totalCountries: 177, cities: 2, distanceKm: 302 })).toBe(
      'Traveler by Serbaros • 2 países (1 %) • 2 ciudades • 302 km',
    );
  });
});
