import { defineTexts } from '@/shared/i18n/define-texts';

export const LANGUAGE_TEXTS = defineTexts(
  {
    title: 'Idioma',
    hint: 'La página se recarga al cambiarlo. Lo que has escrito en tus viajes no se traduce.',
    failed: 'No se pudo guardar el idioma en este dispositivo.',
  },
  {
    title: 'Language',
    hint: 'The page reloads when you change it. What you have written in your trips is not translated.',
    failed: 'The language could not be saved on this device.',
  },
);

/** El aviso va en el idioma que ofrece, no en el de la página: es para quien no entiende este. */
export const LANGUAGE_OFFERS = {
  es: { text: 'Traveler también está en español.', switch: 'Ver en español' },
  en: { text: 'Traveler is also available in English.', switch: 'View in English' },
} as const;
