import { FixedLanguageSwitch, InMemoryLanguageStore } from '../testing/language-doubles';
import { LanguageSettings } from './language-settings';

function setup(enabled: boolean | null, store = new InMemoryLanguageStore('en')) {
  return { store, settings: new LanguageSettings(store, new FixedLanguageSwitch(enabled)) };
}

describe('LanguageSettings', () => {
  it('se ofrece si el despliegue lo activa', async () => {
    expect(await setup(true).settings.offered('es')).toBe(true);
    expect(await setup(false).settings.offered('en')).toBe(false);
  });

  it('sin saberlo (sin red), solo se ofrece a quien ya usa otro idioma', async () => {
    const { settings } = setup(null);
    expect(await settings.offered('es')).toBe(false);
    expect(await settings.offered('en')).toBe(true);
  });

  it('apagado en el despliegue: quien usa inglés vuelve al español', async () => {
    const { settings, store } = setup(false);
    expect(await settings.withdraw('en')).toBe(true);
    expect(store.value).toBeNull();
  });

  it('no toca la elección si está activado, si no se sabe o si ya es español', async () => {
    for (const [enabled, active] of [
      [true, 'en'],
      [null, 'en'],
      [false, 'es'],
    ] as const) {
      const { settings, store } = setup(enabled);
      expect(await settings.withdraw(active)).toBe(false);
      expect(store.value).toBe('en');
    }
  });

  it('si no se pudo borrar, no pide recargar: sería un bucle', async () => {
    const { settings } = setup(false, new InMemoryLanguageStore('en', true));
    expect(await settings.withdraw('en')).toBe(false);
  });
});
