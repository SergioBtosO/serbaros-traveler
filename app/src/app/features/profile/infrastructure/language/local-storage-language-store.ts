import { isLanguage, type Language } from '@/shared/kernel/domain/language';
import { LanguagePreferenceStore } from '../../application/language-ports';

/** La lee también `theme-boot.js` antes del primer pintado. */
export const LANGUAGE_STORAGE_KEY = 'serbaros_traveler_language_v1';

/** Adaptador de LanguagePreferenceStore sobre localStorage (DR-13). */
export class LocalStorageLanguageStore extends LanguagePreferenceStore {
  read(): Language | null {
    try {
      const value = globalThis.localStorage?.getItem(LANGUAGE_STORAGE_KEY);
      return isLanguage(value) ? value : null;
    } catch {
      return null;
    }
  }

  write(language: Language): boolean {
    try {
      globalThis.localStorage.setItem(LANGUAGE_STORAGE_KEY, language);
      return true;
    } catch {
      return false;
    }
  }

  clear(): boolean {
    try {
      globalThis.localStorage.removeItem(LANGUAGE_STORAGE_KEY);
      return true;
    } catch {
      return false;
    }
  }
}
