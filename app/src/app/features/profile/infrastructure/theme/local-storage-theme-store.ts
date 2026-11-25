import { ThemePreferenceStore } from '../../application/theme-preference-store';
import type { ThemeName } from '../../domain/theme';

/** Clave legacy compartida con theme-boot.js (AGENTS.md, claves legacy). */
export const THEME_STORAGE_KEY = 'serbaros_traveler_theme_v1';

/** Adaptador de ThemePreferenceStore sobre localStorage. Única ubicación permitida por DR-13. */
export class LocalStorageThemeStore extends ThemePreferenceStore {
  read(): string | null {
    try {
      return globalThis.localStorage?.getItem(THEME_STORAGE_KEY) ?? null;
    } catch {
      return null;
    }
  }

  write(theme: ThemeName): boolean {
    try {
      globalThis.localStorage.setItem(THEME_STORAGE_KEY, theme);
      return true;
    } catch {
      return false;
    }
  }
}
