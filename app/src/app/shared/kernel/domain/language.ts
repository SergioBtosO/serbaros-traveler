/** Idiomas de la interfaz (ADR-028). Los datos de los viajes no se traducen. */
export const LANGUAGES = ['es', 'en'] as const;
export type Language = (typeof LANGUAGES)[number];

/** Con el que arranca la app mientras nadie elija otro (`D-165`). */
export const DEFAULT_LANGUAGE: Language = 'es';

export const isLanguage = (value: unknown): value is Language =>
  (LANGUAGES as readonly unknown[]).includes(value);
