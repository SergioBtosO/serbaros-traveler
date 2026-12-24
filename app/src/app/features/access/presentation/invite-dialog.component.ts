import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  model,
  signal,
} from '@angular/core';
import { ZardButtonComponent } from '@/shared/components/button';
import { ZardDialogImports } from '@/shared/components/dialog/dialog.imports';
import type { InvitedRole } from '../application/access-ports';
import { roleHint, ROLE_LABELS } from './access-labels';
import { AccessStore } from './access.store';

/** «Invitar»: rol y, si se quiere, a qué integrante corresponde. Devuelve un enlace; no se envía nada. */
@Component({
  selector: 'tr-invite-dialog',
  imports: [...ZardDialogImports, ZardButtonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './invite-dialog.component.html',
})
export class InviteDialogComponent {
  protected readonly store = inject(AccessStore);
  readonly visible = model(false);
  protected readonly roles: readonly InvitedRole[] = ['editor', 'viewer'];
  protected readonly labels = ROLE_LABELS;
  protected readonly role = signal<InvitedRole>('editor');
  protected readonly memberId = signal('');
  protected readonly hint = computed(() => roleHint(this.role()));
  protected readonly error = signal<string | null>(null);

  constructor() {
    effect(() => {
      if (!this.visible()) return;
      this.role.set('editor');
      this.memberId.set('');
      this.error.set(null);
    });
  }

  protected async submit(event: Event): Promise<void> {
    event.preventDefault();
    if (this.store.busy()) return;
    const error = await this.store.invite(this.role(), this.memberId() || null);
    this.error.set(error);
    if (!error) this.visible.set(false);
  }
}
