import { ThemePreferenceStore } from '../application/theme-preference-store';
import type { ThemeName } from '../domain/theme';

/** Doble en memoria de ThemePreferenceStore. `failWrites` simula almacenamiento bloqueado. */
export class InMemoryThemeStore extends ThemePreferenceStore {
  constructor(
    public value: string | null = null,
    public failWrites = false,
  ) {
    super();
  }
  read(): string | null {
    return this.value;
  }
  write(theme: ThemeName): boolean {
    if (this.failWrites) return false;
    this.value = theme;
    return true;
  }
}
