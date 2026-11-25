import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { ZardButtonComponent } from '@/shared/components/button';
import { ZardInputComponent } from '@/shared/components/input';
import { TRAVELER_NAME_MAX } from '../domain/traveler-profile';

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
        <label class="sr-only" [for]="inputId">¿Cómo te llamas?</label>
        <input
          #nameInput
          z-input
          [id]="inputId"
          type="text"
          name="name"
          autocomplete="given-name"
          placeholder="¿Cómo te llamas?"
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
      <button z-button type="submit" zSize="lg" [disabled]="busy()">Comienza a planificar</button>
    </form>
  `,
})
export class TravelerNameFormComponent {
  readonly error = input<string | null>(null);
  readonly busy = input(false);
  readonly submitted = output<string>();

  protected readonly max = TRAVELER_NAME_MAX;
  protected readonly name = signal('');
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
