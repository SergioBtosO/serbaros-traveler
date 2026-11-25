import { TestBed } from '@angular/core/testing';
import { GetThemeQuery } from '../application/get-theme.query';
import { SetTheme } from '../application/set-theme.use-case';
import { ThemePreferenceStore } from '../application/theme-preference-store';
import { InMemoryThemeStore } from '../testing/in-memory-theme-store';
import { ThemeStore } from './theme.store';

function setup(initial: string | null, failWrites = false) {
  const memory = new InMemoryThemeStore(initial, failWrites);
  TestBed.configureTestingModule({
    providers: [
      { provide: ThemePreferenceStore, useValue: memory },
      {
        provide: GetThemeQuery,
        useFactory: (s: ThemePreferenceStore) => new GetThemeQuery(s),
        deps: [ThemePreferenceStore],
      },
      {
        provide: SetTheme,
        useFactory: (s: ThemePreferenceStore) => new SetTheme(s),
        deps: [ThemePreferenceStore],
      },
      ThemeStore,
    ],
  });
  return { memory, store: TestBed.inject(ThemeStore), root: document.documentElement };
}

describe('ThemeStore', () => {
  afterEach(() => {
    document.documentElement.removeAttribute('data-theme');
    document.documentElement.classList.remove('dark');
  });

  it('aplica el tema guardado al crearse', () => {
    const { store, root } = setup('daylight');
    expect(store.theme()).toBe('daylight');
    expect(root.dataset['theme']).toBe('daylight');
    expect(root.classList.contains('dark')).toBe(false);
  });

  it('sin tema guardado aplica obsidian con la clase dark', () => {
    const { store, root } = setup(null);
    expect(store.theme()).toBe('obsidian');
    expect(root.dataset['theme']).toBe('obsidian');
    expect(root.classList.contains('dark')).toBe(true);
  });

  it('toggle cambia, aplica y persiste el tema', () => {
    const { store, memory, root } = setup('obsidian');
    store.toggle();
    expect(store.theme()).toBe('daylight');
    expect(root.dataset['theme']).toBe('daylight');
    expect(memory.value).toBe('daylight');
  });

  it('si no se puede persistir, el tema se aplica igualmente y registra el fallo sin PII (m10)', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    try {
      const { store, memory, root } = setup('obsidian', true);
      store.select('daylight');
      expect(root.dataset['theme']).toBe('daylight');
      expect(memory.value).toBe('obsidian');
      expect(warn).toHaveBeenCalledTimes(1);
      expect(warn.mock.calls[0]?.[0]).toContain('THEME_NOT_PERSISTED');
    } finally {
      warn.mockRestore();
    }
  });
});
