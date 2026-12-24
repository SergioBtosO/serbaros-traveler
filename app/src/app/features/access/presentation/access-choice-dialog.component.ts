import {
  ChangeDetectionStrategy,
  Component,
  effect,
  input,
  model,
  output,
  signal,
} from '@angular/core';
import { ZardButtonComponent } from '@/shared/components/button';
import { ZardDialogImports } from '@/shared/components/dialog/dialog.imports';

export interface AccessOption {
  readonly value: string;
  readonly label: string;
  readonly hint?: string;
}

/** Elegir una opción y confirmarla: el rol de una persona o su integrante. */
@Component({
  selector: 'tr-access-choice-dialog',
  imports: [...ZardDialogImports, ZardButtonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './access-choice-dialog.component.html',
})
export class AccessChoiceDialogComponent {
  readonly visible = model(false);
  readonly title = input.required<string>();
  readonly description = input('');
  readonly options = input.required<readonly AccessOption[]>();
  readonly current = input<string | null>(null);
  readonly confirmLabel = input('Guardar');
  readonly chosen = output<string>();
  protected readonly value = signal<string | null>(null);

  constructor() {
    effect(() => {
      if (this.visible()) this.value.set(this.current());
    });
  }

  protected submit(event: Event): void {
    event.preventDefault();
    const value = this.value();
    if (value === null || value === this.current()) return;
    this.visible.set(false);
    this.chosen.emit(value);
  }
}
