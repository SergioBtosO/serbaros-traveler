import { DEFAULT_LANGUAGE, type Language } from '@/shared/kernel/domain/language';
import type { LanguagePreferenceStore, LanguageSwitch } from './language-ports';

/**
 * Idioma de la interfaz (ADR-028). El guardado se aplica al arrancar, así que cambiarlo exige recargar:
 * de eso se encarga la presentación.
 */
export class LanguageSettings {
  constructor(
    private readonly preference: LanguagePreferenceStore,
    private readonly languages: LanguageSwitch,
  ) {}

  /** Si se puede elegir idioma. Sin respuesta, solo para quien ya usa otro: así puede volver. */
  async offered(active: Language): Promise<boolean> {
    return (await this.languages.enabled()) ?? active !== DEFAULT_LANGUAGE;
  }

  /** `false`: no se pudo guardar. */
  choose(language: Language): boolean {
    return this.preference.write(language);
  }

  chosen(): boolean {
    return this.preference.read() !== null;
  }

  /**
   * Un «no» explícito del despliegue devuelve al español a quien usa otro idioma. `true`: hay que
   * recargar. No saberlo (sin red) no cambia nada.
   */
  async withdraw(active: Language): Promise<boolean> {
    if (active === DEFAULT_LANGUAGE || (await this.languages.enabled()) !== false) return false;
    return this.preference.clear();
  }
}
