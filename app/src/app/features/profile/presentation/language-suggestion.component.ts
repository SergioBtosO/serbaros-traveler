import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { ZardButtonComponent } from '@/shared/components/button';
import { LANGUAGE_META } from '@/shared/i18n/language';
import { LANGUAGES } from '@/shared/kernel/domain/language';
import { LanguageStore } from './language.store';
import { LANGUAGE_OFFERS } from './language.texts';

/**
 * Ofrece el idioma del navegador si no es el de la página (`D-165`). Solo hasta que la persona elige:
 * quedarse con el actual también se recuerda.
 */
@Component({
  selector: 'tr-language-suggestion',
  imports: [ZardButtonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (offer(); as o) {
      <div
        role="status"
        data-testid="language-suggestion"
        [attr.lang]="o.language"
        class="bg-card m-3 flex flex-wrap items-center gap-3 rounded-lg border px-4 py-3 text-sm"
      >
        <p class="basis-full sm:flex-1 sm:basis-48">{{ o.text }}</p>
        <button z-button type="button" class="min-h-11" (click)="store.select(o.language)">
          {{ o.switch }}
        </button>
        <button
          z-button
          zType="ghost"
          type="button"
          class="min-h-11"
          [attr.lang]="store.active"
          (click)="store.select(store.active)"
        >
          {{ current }}
        </button>
      </div>
    }
  `,
})
export class LanguageSuggestionComponent {
  protected readonly store = inject(LanguageStore);
  protected readonly current = LANGUAGE_META[this.store.active].name;
  private readonly browser = inject(DOCUMENT).defaultView?.navigator.language ?? '';
  protected readonly offer = computed(() => {
    if (!this.store.offered() || !this.store.undecided()) return null;
    const language = LANGUAGES.find((l) => this.browser.toLowerCase().split('-')[0] === l);
    if (!language || language === this.store.active) return null;
    return { language, ...LANGUAGE_OFFERS[language] };
  });
}
