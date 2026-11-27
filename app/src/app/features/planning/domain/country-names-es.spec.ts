import worldAtlas from 'world-atlas/countries-110m.json';
import { COUNTRY_NAMES_ES, countryNameEs } from './country-names-es';

describe('countryNameEs (TV1-027)', () => {
  it('traduce los nombres del atlas y, si falta uno, deja el inglés como el legacy', () => {
    expect(countryNameEs('Spain')).toBe('España');
    expect(countryNameEs('United States of America')).toBe(
      COUNTRY_NAMES_ES['United States of America'],
    );
    expect(countryNameEs('Atlantis')).toBe('Atlantis');
    expect(countryNameEs('constructor')).toBe('constructor');
  });

  it('tiene nombre en español para los 177 países del atlas 110m', () => {
    const geometries = (
      worldAtlas as { objects: { countries: { geometries: { properties?: { name?: string } }[] } } }
    ).objects.countries.geometries;
    const names = geometries.map((g) => g.properties?.name).filter((n): n is string => !!n);
    expect(names).toHaveLength(177);
    expect(names.filter((n) => !Object.hasOwn(COUNTRY_NAMES_ES, n))).toEqual([]);
  });
});
