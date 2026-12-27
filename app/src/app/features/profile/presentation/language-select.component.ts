import { booleanAttribute, ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { ZardButtonComponent } from '@/shared/components/button';
import { LANGUAGE_META } from '@/shared/i18n/language';
import { LANGUAGES } from '@/shared/kernel/domain/language';
import { LanguageStore } from './language.store';
import { LANGUAGE_TEXTS } from './language.texts';

/** Selector de idioma (ADR-028). No pinta nada si el despliegue no lo ofrece. */
@Component({
  selector: 'tr-language-select',
  imports: [ZardButtonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (store.offered()) {
      <div class="flex gap-2" role="group" [attr.aria-label]="t.title" data-testid="language">
        @for (option of options; track option.value) {
          <button
            z-button
            type="button"
            class="min-h-11 min-w-11"
            [zType]="store.active === option.value ? 'default' : 'outline'"
            [attr.lang]="option.value"
            [attr.aria-pressed]="store.active === option.value"
            [attr.aria-label]="compact() ? option.short + ' · ' + option.name : null"
            (click)="store.select(option.value)"
          >
            {{ compact() ? option.short : option.name }}
          </button>
        }
      </div>
      @if (store.failed()) {
        <p class="text-destructive mt-2 text-sm" role="alert">{{ t.failed }}</p>
      }
    }
  `,
})
export class LanguageSelectComponent {
  protected readonly store = inject(LanguageStore);
  protected readonly t = LANGUAGE_TEXTS();
  /** «ES» y «EN», para las cabeceras. */
  readonly compact = input(false, { transform: booleanAttribute });
  protected readonly options = LANGUAGES.map((value) => ({
    value,
    name: LANGUAGE_META[value].name,
    short: value.toUpperCase(),
  }));
}
