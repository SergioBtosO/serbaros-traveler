/**
 * Tema visual del Viajero (D-11). Valores del legacy: 'obsidian' (oscuro, por defecto) y 'daylight' (claro).
 * Cualquier otro valor guardado se interpreta como el tema por defecto, igual que el legacy.
 */
export const THEMES = ['obsidian', 'daylight'] as const;
export type ThemeName = (typeof THEMES)[number];

export const DEFAULT_THEME: ThemeName = 'obsidian';

export function parseTheme(value: unknown): ThemeName {
  return value === 'daylight' ? 'daylight' : DEFAULT_THEME;
}

export function isThemeName(value: unknown): value is ThemeName {
  return (THEMES as readonly unknown[]).includes(value);
}

export function toggleTheme(theme: ThemeName): ThemeName {
  return theme === 'daylight' ? 'obsidian' : 'daylight';
}
