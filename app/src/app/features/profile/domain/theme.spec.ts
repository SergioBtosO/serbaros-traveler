import { DEFAULT_THEME, isThemeName, parseTheme, toggleTheme } from './theme';

describe('Theme (dominio)', () => {
  it('el tema por defecto es obsidian, como el legacy', () => {
    expect(DEFAULT_THEME).toBe('obsidian');
  });

  it('parseTheme acepta daylight y trata cualquier otro valor como obsidian', () => {
    expect(parseTheme('daylight')).toBe('daylight');
    expect(parseTheme('obsidian')).toBe('obsidian');
    expect(parseTheme(null)).toBe('obsidian');
    expect(parseTheme('DAYLIGHT')).toBe('obsidian');
    expect(parseTheme(42)).toBe('obsidian');
  });

  it('isThemeName solo admite los dos temas', () => {
    expect(isThemeName('daylight')).toBe(true);
    expect(isThemeName('obsidian')).toBe(true);
    expect(isThemeName('dark')).toBe(false);
    expect(isThemeName(undefined)).toBe(false);
  });

  it('toggleTheme alterna entre los dos temas', () => {
    expect(toggleTheme('obsidian')).toBe('daylight');
    expect(toggleTheme('daylight')).toBe('obsidian');
  });
});
