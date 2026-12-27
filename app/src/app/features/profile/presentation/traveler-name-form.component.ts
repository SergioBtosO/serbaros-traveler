import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  input,
  linkedSignal,
  output,
  viewChild,
} from '@angular/core';
import { ZardButtonComponent } from '@/shared/components/button';
import { ZardInputComponent } from '@/shared/components/input';
import { TRAVELER_NAME_MAX } from '../domain/traveler-profile';
import { ONBOARDING_TEXTS } from './onboarding.texts';

let nextId = 0;

/**
 * Formulario «¿Cómo te llamas?» de la portada (P01). La portada lo usa dos veces, como el legacy.
 * Solo recoge el texto: la validación es del dominio (StartAsTraveler) y el error llega por `error`.
 */
@Component({
  selector: 'tr-traveler-name-form',
  imports: [ZardInputComponent, ZardButtonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <form
      class="flex flex-col gap-2 sm:flex-row sm:items-start"
      (submit)="submit($event)"
      novalidate
    >
      <div class="flex flex-1 flex-col gap-1">
        <label class="sr-only" [for]="inputId">{{ t.yourName }}</label>
        <input
          #nameInput
          z-input
          [id]="inputId"
          type="text"
          name="name"
          autocomplete="given-name"
          [attr.placeholder]="t.yourName"
          [attr.maxlength]="max"
          [value]="name()"
          [attr.aria-invalid]="error() ? true : null"
          [attr.aria-describedby]="error() ? errorId : null"
          (input)="name.set($any($event.target).value)"
        />
        @if (error()) {
          <p [id]="errorId" class="text-destructive text-sm" role="alert">{{ error() }}</p>
        }
      </div>
      <button z-button type="submit" zSize="lg" [disabled]="busy()">{{ submitLabel() }}</button>
    </form>
  `,
})
export class TravelerNameFormComponent {
  protected readonly t = ONBOARDING_TEXTS();
  readonly error = input<string | null>(null);
  readonly busy = input(false);
  /** Nombre ya escrito, para confirmarlo o cambiarlo. */
  readonly initial = input('');
  readonly submitLabel = input(ONBOARDING_TEXTS().startPlanning);
  readonly submitted = output<string>();

  protected readonly max = TRAVELER_NAME_MAX;
  protected readonly name = linkedSignal(() => this.initial());
  protected readonly inputId = `traveler-name-${++nextId}`;
  protected readonly errorId = `${this.inputId}-error`;
  private readonly nameInput = viewChild.required('nameInput', {
    read: ElementRef,
  });

  focus(): void {
    const el = this.nameInput().nativeElement as HTMLInputElement;
    el.scrollIntoView?.({ block: 'center' });
    el.focus();
  }

  protected submit(event: Event): void {
    event.preventDefault();
    this.submitted.emit(this.name());
  }
}
