/** Marcas diacríticas combinantes (U+0300–U+036F) que deja `normalize('NFD')`. */
const COMBINING_MARKS = new RegExp('[\\u0300-\\u036f]', 'g');

/**
 * Normaliza un nombre para compararlo (legacy `normalizeText`, l. 6974): sin tildes, en minúsculas y,
 * además, sin espacios sobrantes. Solo sirve para comparar; el nombre se guarda como lo escribe el usuario.
 */
export function normalizeForComparison(value: string): string {
  return value
    .normalize('NFD')
    .replace(COMBINING_MARKS, '')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ');
}

/** Recorta y colapsa los espacios internos (entrada de formularios). */
export const cleanText = (value: string): string => value.trim().replace(/\s+/g, ' ');
