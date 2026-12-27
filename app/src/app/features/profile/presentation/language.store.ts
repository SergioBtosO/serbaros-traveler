import { DOCUMENT, inject, Injectable, InjectionToken, signal } from '@angular/core';
import { activeLanguage } from '@/shared/i18n/language';
import type { Language } from '@/shared/kernel/domain/language';
import { LanguageSettings } from '../application/language-settings';

/** Recarga la página. Aparte para poder probarlo. */
export const PAGE_RELOAD = new InjectionToken<() => void>('PAGE_RELOAD', {
  providedIn: 'root',
  factory: () => {
    const document = inject(DOCUMENT);
    return () => document.location.reload();
  },
});

/** Estado de UI del idioma. La raíz lo crea al arrancar, por si el despliegue ya no lo ofrece. */
@Injectable()
export class LanguageStore {
  private readonly settings = inject(LanguageSettings);
  private readonly reload = inject(PAGE_RELOAD);

  /** Fijo hasta recargar (ADR-028). */
  readonly active: Language = activeLanguage();
  /** Este despliegue permite elegir. */
  readonly offered = signal(false);
  /** Nadie ha elegido todavía en este dispositivo. */
  readonly undecided = signal(!this.settings.chosen());
  readonly failed = signal(false);

  constructor() {
    void this.settings.offered(this.active).then((offered) => this.offered.set(offered));
    void this.settings.withdraw(this.active).then((changed) => {
      if (changed) this.reload();
    });
  }

  select(language: Language): void {
    const saved = this.settings.choose(language);
    this.failed.set(!saved);
    if (!saved) return;
    this.undecided.set(false);
    if (language !== this.active) this.reload();
  }
}
