import type { Language } from '@/shared/kernel/domain/language';
import { activeLanguage, LANGUAGE_META } from './language';

/** La misma forma en otro idioma: mismas claves, mismos parámetros y listas igual de largas. */
export type Translated<T> = T extends string
  ? string
  : T extends (...args: infer A) => string
    ? (...args: A) => string
    : { readonly [K in keyof T]: Translated<T[K]> };

/**
 * Textos de una pantalla en cada idioma (ADR-028), en un archivo `*.texts.ts`. El español fija la forma:
 * si a otro idioma le falta o le sobra una clave, no compila. Devuelve una función que da los del idioma
 * activo: `protected readonly t = PROFILE_TEXTS();` y en la plantilla `{{ t.title }}`.
 */
export function defineTexts<const T extends object>(
  es: T,
  en: NoInfer<Translated<T>>,
): () => Translated<T> {
  const texts: Readonly<Record<Language, Translated<T>>> = {
    es: es as unknown as Translated<T>,
    en,
  };
  return () => texts[activeLanguage()];
}

/** «1 noche», «2 noches»: la forma la decide `Intl.PluralRules`, no un `=== 1`. */
export function plural(
  language: Language,
  count: number,
  forms: { readonly one: string; readonly other: string },
): string {
  const { locale } = LANGUAGE_META[language];
  const one = new Intl.PluralRules(locale).select(count) === 'one';
  return `${new Intl.NumberFormat(locale).format(count)} ${one ? forms.one : forms.other}`;
}
