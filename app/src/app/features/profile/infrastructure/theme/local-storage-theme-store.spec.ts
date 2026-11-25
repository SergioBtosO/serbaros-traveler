import { themePreferenceStoreContract } from '../../testing/theme-preference-store.contract';
import { InMemoryThemeStore } from '../../testing/in-memory-theme-store';
import { LocalStorageThemeStore, THEME_STORAGE_KEY } from './local-storage-theme-store';

describe('LocalStorageThemeStore', () => {
  beforeEach(() => localStorage.clear());

  themePreferenceStoreContract('localStorage', () => new LocalStorageThemeStore());

  it('usa la clave legacy serbaros_traveler_theme_v1 con el valor en texto plano', () => {
    new LocalStorageThemeStore().write('daylight');
    expect(THEME_STORAGE_KEY).toBe('serbaros_traveler_theme_v1');
    expect(localStorage.getItem('serbaros_traveler_theme_v1')).toBe('daylight');
  });

  it('lee el valor que dejó el legacy', () => {
    localStorage.setItem('serbaros_traveler_theme_v1', 'daylight');
    expect(new LocalStorageThemeStore().read()).toBe('daylight');
  });

  it('si el almacenamiento falla, read devuelve null y write false', () => {
    const get = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('bloqueado');
    });
    const set = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });
    const store = new LocalStorageThemeStore();
    expect(store.read()).toBeNull();
    expect(store.write('daylight')).toBe(false);
    get.mockRestore();
    set.mockRestore();
  });
});

describe('InMemoryThemeStore', () => {
  let shared: InMemoryThemeStore;
  beforeEach(() => (shared = new InMemoryThemeStore()));
  // La "persistencia" del doble es la propia instancia, compartida dentro de cada test.
  themePreferenceStoreContract('memoria', () => shared);
});
