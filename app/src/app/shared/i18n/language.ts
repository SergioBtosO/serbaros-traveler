import { DEFAULT_LANGUAGE, isLanguage, type Language } from '@/shared/kernel/domain/language';

interface LanguageMeta {
  /** Su nombre en el propio idioma: quien lo busca puede no entender el actual. */
  readonly name: string;
  /** Formato de fechas, números y moneda (`Intl`). El inglés es el británico (`D-168`). */
  readonly locale: string;
}

export const LANGUAGE_META: Readonly<Record<Language, LanguageMeta>> = {
  es: { name: 'Español', locale: 'es-ES' },
  en: { name: 'English', locale: 'en-GB' },
};

/**
 * Idioma de la página. `theme-boot.js` lo pone en `<html lang>` antes de cargar la app y no cambia
 * hasta recargar (ADR-028), así que se puede leer también al evaluar un módulo.
 */
export function activeLanguage(): Language {
  const lang = document.documentElement.lang;
  return isLanguage(lang) ? lang : DEFAULT_LANGUAGE;
}

export const activeLocale = (): string => LANGUAGE_META[activeLanguage()].locale;
