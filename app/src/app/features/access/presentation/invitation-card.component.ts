import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, output, signal } from '@angular/core';
import { ZardButtonComponent } from '@/shared/components/button';
import { ReceivedInvitation, type InvitationAnswer } from '../application/received-invitation';
import { roleHint, ROLE_LABELS } from './access-labels';
import { COMMON_TEXTS } from '@/shared/i18n/common.texts';
import { errorText } from '@/shared/i18n/error-texts';
import { INVITATION_CARD_TEXTS } from './access.texts';

/** Vista previa de una invitación y su aceptación. Solo se crea con la sesión iniciada. */
@Component({
  selector: 'tr-invitation-card',
  imports: [DatePipe, ZardButtonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './invitation-card.component.html',
})
export class InvitationCardComponent {
  private readonly invitation = inject(ReceivedInvitation);
  /** El viaje que hay que abrir. */
  readonly entered = output<string>();
  readonly dismissed = output<void>();
  protected readonly t = INVITATION_CARD_TEXTS();
  protected readonly common = COMMON_TEXTS();
  protected readonly errorText = errorText;
  protected readonly labels = ROLE_LABELS;
  protected readonly hintOf = roleHint;
  protected readonly answer = signal<InvitationAnswer | null>(null);
  protected readonly busy = signal(false);

  constructor() {
    void this.load();
  }

  protected load(): Promise<void> {
    this.answer.set(null);
    return this.ask(() => this.invitation.preview());
  }

  protected accept(): Promise<void> {
    return this.ask(() => this.invitation.accept());
  }

  private async ask(question: () => Promise<InvitationAnswer>): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    try {
      const answer = await question();
      // Con el vínculo por confirmar se le explica antes de entrar.
      if (answer.kind === 'member' && !answer.linkPending) this.entered.emit(answer.tripId);
      else this.answer.set(answer);
    } finally {
      this.busy.set(false);
    }
  }
}
