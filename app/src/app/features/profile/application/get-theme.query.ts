import { parseTheme, type ThemeName } from '../domain/theme';
import type { ThemePreferenceStore } from './theme-preference-store';

/** Consulta: tema vigente del Viajero (por defecto obsidian). */
export class GetThemeQuery {
  constructor(private readonly store: ThemePreferenceStore) {}

  execute(): ThemeName {
    return parseTheme(this.store.read());
  }
}
