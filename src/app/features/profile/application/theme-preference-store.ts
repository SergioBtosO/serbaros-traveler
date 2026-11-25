import type { ThemeName } from '../domain/theme';

/**
 * Puerto de salida del tema (hexagonal-architecture §4). Lectura síncrona: el tema se aplica antes
 * del primer pintado. Adaptador V1: LocalStorageThemeStore (`serbaros_traveler_theme_v1`).
 */
export abstract class ThemePreferenceStore {
  /** Valor guardado o `null` si no hay ninguno o no se puede leer. */
  abstract read(): string | null;
  /** Devuelve `false` si no se pudo guardar (almacenamiento bloqueado o lleno). */
  abstract write(theme: ThemeName): boolean;
}
