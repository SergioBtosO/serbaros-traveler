import worldAtlas from 'world-atlas/countries-110m.json';
import { countryKeyFromAtlasName } from './atlas-country-keys';

describe('countryKeyFromAtlasName', () => {
  it('coincide con el atlas instalado', () => {
    const { geometries } = (
      worldAtlas as {
        objects: { countries: { geometries: { id?: string; properties: { name: string } }[] } };
      }
    ).objects.countries;
    for (const { id, properties } of geometries) {
      const { name } = properties;
      expect(countryKeyFromAtlasName(name)).toBe(id ?? name.replace(/\s+/g, '_'));
    }
  });

  it('devuelve null si el nombre no es del atlas', () => {
    expect(countryKeyFromAtlasName('Atlántida')).toBeNull();
    expect(countryKeyFromAtlasName('')).toBeNull();
  });
});
