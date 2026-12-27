import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  Injector,
  signal,
  viewChild,
} from '@angular/core';
import { ZardAlertDialogImports } from '@/shared/components/alert-dialog';
import { ZardButtonComponent } from '@/shared/components/button';
import { AccountStore } from './account.store';
import { ACCOUNT_TEXTS } from './account.texts';

type Step = 'ask' | 'kept' | 'failed';

/**
 * Pregunta qué hacer con la copia sin conexión de otra cuenta (`D-153`). No dice de quién es. Cerrar sin
 * elegir (Escape) la conserva y se vuelve a preguntar al abrir la app.
 */
@Component({
  selector: 'tr-other-copy-dialog',
  imports: [...ZardAlertDialogImports, ZardButtonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './other-copy-dialog.component.html',
})
export class OtherCopyDialogComponent {
  protected readonly t = ACCOUNT_TEXTS().otherCopy;
  private readonly account = inject(AccountStore);
  private readonly injector = inject(Injector);
  private readonly done = viewChild<unknown, ElementRef<HTMLElement>>('done', { read: ElementRef });

  protected readonly visible = signal(false);
  protected readonly step = signal<Step>('ask');
  protected readonly view = computed(() => this.t[this.step()]);

  constructor() {
    effect(() => {
      if (!this.account.otherCopy()) return;
      this.step.set('ask');
      this.visible.set(true);
    });
  }

  protected async erase(): Promise<void> {
    if (await this.account.eraseOtherCopies()) this.visible.set(false);
    else this.explain('failed');
  }

  protected keep(): void {
    void this.account.keepOtherCopies();
    this.explain('kept');
  }

  /** El botón pulsado desaparece: el foco pasa al que queda. */
  private explain(step: Step): void {
    this.step.set(step);
    afterNextRender(() => this.done()?.nativeElement.focus(), { injector: this.injector });
  }
}
