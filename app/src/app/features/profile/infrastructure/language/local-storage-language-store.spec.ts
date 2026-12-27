import { LANGUAGE_STORAGE_KEY, LocalStorageLanguageStore } from './local-storage-language-store';

describe('LocalStorageLanguageStore', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => vi.restoreAllMocks());

  it('guarda, lee y borra la elección', () => {
    const store = new LocalStorageLanguageStore();
    expect(store.read()).toBeNull();
    expect(store.write('en')).toBe(true);
    // theme-boot.js lee esta clave y este valor en texto plano.
    expect(LANGUAGE_STORAGE_KEY).toBe('serbaros_traveler_language_v1');
    expect(localStorage.getItem('serbaros_traveler_language_v1')).toBe('en');
    expect(new LocalStorageLanguageStore().read()).toBe('en');
    expect(store.clear()).toBe(true);
    expect(store.read()).toBeNull();
  });

  it('un valor desconocido cuenta como no haber elegido', () => {
    localStorage.setItem(LANGUAGE_STORAGE_KEY, 'fr');
    expect(new LocalStorageLanguageStore().read()).toBeNull();
  });

  it('si el almacenamiento falla, no lanza', () => {
    for (const method of ['getItem', 'setItem', 'removeItem'] as const)
      vi.spyOn(Storage.prototype, method).mockImplementation(() => {
        throw new Error('bloqueado');
      });
    const store = new LocalStorageLanguageStore();
    expect([store.read(), store.write('en'), store.clear()]).toEqual([null, false, false]);
  });
});
