import type { Language } from '@/shared/kernel/domain/language';
import { LanguagePreferenceStore, LanguageSwitch } from '../application/language-ports';

export class InMemoryLanguageStore extends LanguagePreferenceStore {
  constructor(
    public value: Language | null = null,
    public failWrites = false,
  ) {
    super();
  }
  read(): Language | null {
    return this.value;
  }
  write(language: Language): boolean {
    if (this.failWrites) return false;
    this.value = language;
    return true;
  }
  clear(): boolean {
    if (this.failWrites) return false;
    this.value = null;
    return true;
  }
}

export class FixedLanguageSwitch extends LanguageSwitch {
  constructor(public value: boolean | null = false) {
    super();
  }
  async enabled(): Promise<boolean | null> {
    return this.value;
  }
}
