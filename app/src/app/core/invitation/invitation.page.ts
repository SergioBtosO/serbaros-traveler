import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { Router } from '@angular/router';
import { ReceivedInvitation } from '@/features/access/public-api';
import { InvitationCardComponent } from '@/features/access/ui';
import {
  AccountBannerComponent,
  AccountStore,
  LanguageSelectComponent,
  LanguageSuggestionComponent,
} from '@/features/profile/ui';
import { ZardButtonComponent } from '@/shared/components/button';
import { BrandLogoComponent } from '@/shared/ui/brand-logo.component';
import { COMMON_TEXTS } from '@/shared/i18n/common.texts';
import { INVITATION_TEXTS } from './invitation.texts';

/** Quien abre el enlace de una invitación: entrar con su cuenta, verla y aceptarla (TV2-021). */
@Component({
  selector: 'tr-invitation-page',
  imports: [
    AccountBannerComponent,
    BrandLogoComponent,
    InvitationCardComponent,
    LanguageSelectComponent,
    LanguageSuggestionComponent,
    ZardButtonComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './invitation.page.html',
})
export class InvitationPage {
  protected readonly t = INVITATION_TEXTS();
  protected readonly common = COMMON_TEXTS();
  protected readonly account = inject(AccountStore);
  private readonly invitation = inject(ReceivedInvitation);
  private readonly router = inject(Router);
  /** Objeto nuevo en cada llegada: con otro enlace, se vuelve a preguntar. */
  readonly arrival = input<object>({});
  /** `null` mientras no se sabe, y también si no se pudo saber. */
  private readonly available = signal<boolean | null>(null);
  private readonly checked = signal(false);
  private readonly waiting = signal(false);

  protected readonly step = computed(() => {
    if (this.account.signedIn()) return this.waiting() ? 'card' : 'none';
    if (!this.checked()) return 'checking';
    if (this.available() === false) return 'no-accounts';
    return this.waiting() ? 'enter' : 'none';
  });
  /** Uno por llegada: `@for` con `track` crea otra tarjeta. */
  protected readonly arrivals = computed(() => [this.arrival()]);

  constructor() {
    effect(() => {
      this.arrival();
      untracked(() => this.waiting.set(this.invitation.waiting()));
    });
    void this.account.availability().then((available) => {
      this.available.set(available);
      this.checked.set(true);
    });
  }

  protected open(tripId: string): void {
    void this.router.navigateByUrl(`/viajes/${tripId}`, { replaceUrl: true });
  }

  protected dismiss(): void {
    this.invitation.discard();
    void this.router.navigateByUrl('/', { replaceUrl: true });
  }
}
