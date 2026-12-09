import { DOCUMENT, inject, Injectable, signal } from '@angular/core';
import { GetThemeQuery } from '../application/get-theme.query';
import { SetTheme } from '../application/set-theme.use-case';
import { toggleTheme, type ThemeName } from '../domain/theme';

/**
 * Color de la barra del navegador por tema: el fondo del tema (manual de marca §5,
 * `--tr-bg` en traveler-tokens.css). Debe coincidir con theme-boot.js.
 */
export const THEME_COLOR: Record<ThemeName, string> = { obsidian: '#080D1A', daylight: '#F8FAFC' };

/**
 * Estado de UI del tema con Signals. Invoca los casos de uso y refleja el tema en <html>
 * (data-theme y la clase .dark que usa el variant de Zard). No toca el almacenamiento.
 */
@Injectable()
export class ThemeStore {
  private readonly document = inject(DOCUMENT);
  private readonly getTheme = inject(GetThemeQuery);
  private readonly setTheme = inject(SetTheme);

  private readonly _theme = signal<ThemeName>(this.getTheme.execute());
  readonly theme = this._theme.asReadonly();

  constructor() {
    this.apply(this._theme());
  }

  toggle(): void {
    this.select(toggleTheme(this._theme()));
  }

  select(theme: ThemeName): void {
    // Aunque no se pueda persistir, el tema se aplica en la sesión actual (igual que el legacy).
    const result = this.setTheme.execute(theme);
    if (!result.ok) {
      console.warn(`No se pudo guardar la preferencia de tema (${result.error.code}).`);
    }
    this._theme.set(theme);
    this.apply(theme);
  }

  private apply(theme: ThemeName): void {
    const root = this.document.documentElement;
    const scheme = theme === 'daylight' ? 'light' : 'dark';
    root.setAttribute('data-theme', theme);
    root.classList.toggle('dark', theme === 'obsidian');
    root.style.colorScheme = scheme;
    // La barra del navegador móvil sigue al tema elegido, no al del sistema (segunda opinión S01, m6).
    this.document.querySelector('meta[name="color-scheme"]')?.setAttribute('content', scheme);
    this.document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', THEME_COLOR[theme]);
  }
}
