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

type Step = 'ask' | 'kept' | 'failed';

const VIEWS: Readonly<Record<Step, { readonly title: string; readonly text: string }>> = {
  ask: {
    title: 'Queda una copia de otra cuenta en este navegador',
    text: 'Es una copia para ver sus viajes sin conexión. Esos viajes siguen guardados en su cuenta, aunque borres la copia.',
  },
  kept: {
    title: 'La copia se conserva',
    text: 'La copia no se mostrará en tu cuenta. Se borrará al abrir Traveler cuando pasen 30 días desde la última conexión de esa cuenta.',
  },
  failed: {
    title: 'No se pudo borrar la copia',
    text: 'Sigue en este navegador, pero no se mostrará en tu cuenta. Volveremos a preguntarte la próxima vez que abras Traveler.',
  },
};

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
  private readonly account = inject(AccountStore);
  private readonly injector = inject(Injector);
  private readonly done = viewChild<unknown, ElementRef<HTMLElement>>('done', { read: ElementRef });

  protected readonly visible = signal(false);
  protected readonly step = signal<Step>('ask');
  protected readonly view = computed(() => VIEWS[this.step()]);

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
