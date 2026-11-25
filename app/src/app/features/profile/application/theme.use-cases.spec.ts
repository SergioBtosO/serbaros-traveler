import { InMemoryThemeStore } from '../testing/in-memory-theme-store';
import { GetThemeQuery } from './get-theme.query';
import { SetTheme } from './set-theme.use-case';

describe('Casos de uso del tema', () => {
  it('GetThemeQuery devuelve obsidian sin valor guardado', () => {
    expect(new GetThemeQuery(new InMemoryThemeStore()).execute()).toBe('obsidian');
  });

  it('GetThemeQuery normaliza un valor desconocido a obsidian', () => {
    expect(new GetThemeQuery(new InMemoryThemeStore('sepia')).execute()).toBe('obsidian');
  });

  it('SetTheme guarda un tema válido', () => {
    const store = new InMemoryThemeStore();
    const result = new SetTheme(store).execute('daylight');
    expect(result).toEqual({ ok: true, value: 'daylight' });
    expect(store.value).toBe('daylight');
  });

  it('SetTheme rechaza un tema no válido sin escribir', () => {
    const store = new InMemoryThemeStore('obsidian');
    const result = new SetTheme(store).execute('sepia');
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe('THEME_INVALID');
    expect(store.value).toBe('obsidian');
  });

  it('SetTheme informa si no se pudo persistir', () => {
    const result = new SetTheme(new InMemoryThemeStore(null, true)).execute('daylight');
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe('THEME_NOT_PERSISTED');
  });
});
