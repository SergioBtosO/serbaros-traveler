import type { ThemePreferenceStore } from '../application/theme-preference-store';

/**
 * Test de contrato del puerto ThemePreferenceStore: todo adaptador (memoria, localStorage,
 * Capacitor Preferences en V3) debe pasarlo. `create` recibe un estado limpio.
 */
export function themePreferenceStoreContract(
  name: string,
  create: () => ThemePreferenceStore,
): void {
  describe(`ThemePreferenceStore · contrato · ${name}`, () => {
    it('sin valor guardado devuelve null', () => {
      expect(create().read()).toBeNull();
    });

    it('lo escrito se lee de vuelta', () => {
      const store = create();
      expect(store.write('daylight')).toBe(true);
      expect(store.read()).toBe('daylight');
      expect(store.write('obsidian')).toBe(true);
      expect(store.read()).toBe('obsidian');
    });

    it('otra instancia lee el mismo valor (persistencia)', () => {
      create().write('daylight');
      expect(create().read()).toBe('daylight');
    });
  });
}
