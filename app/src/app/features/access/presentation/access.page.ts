import { DatePipe, DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideCopy, lucideUserPlus } from '@ng-icons/lucide';
import { map } from 'rxjs';
import { ZardButtonComponent } from '@/shared/components/button';
import type { TripId } from '@/shared/kernel/domain/ids';
import type { TripRole } from '@/shared/kernel/domain/trip-permissions';
import { ConfirmDialogComponent } from '@/shared/ui/confirm-dialog.component';
import { ContextualActionService } from '@/shared/ui/contextual-action.service';
import { TripPermissions } from '@/shared/ui/trip-permissions.service';
import type { PendingInvitation, PersonWithAccess } from '../application/access-ports';
import { AccessChoiceDialogComponent } from './access-choice-dialog.component';
import { roleOption, ROLE_LABELS } from './access-labels';
import { AccessStore } from './access.store';
import { InviteDialogComponent } from './invite-dialog.component';

interface Question {
  readonly title: string;
  readonly description: string;
  readonly confirmLabel: string;
  readonly destructive: boolean;
  readonly run: () => unknown;
}

/**
 * «Accesos» de un viaje de la cuenta (TV2-021; 07, §5): quién entra, con qué rol y qué integrante es.
 * Un `owner` invita, cambia roles, confirma vínculos y expulsa; los demás ven la lista y pueden salir.
 */
@Component({
  selector: 'tr-access-page',
  imports: [
    AccessChoiceDialogComponent,
    ConfirmDialogComponent,
    DatePipe,
    InviteDialogComponent,
    NgIcon,
    ZardButtonComponent,
  ],
  viewProviders: [provideIcons({ lucideCopy, lucideUserPlus })],
  providers: [AccessStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './access.page.html',
})
export class AccessPage {
  protected readonly store = inject(AccessStore);
  protected readonly access = inject(TripPermissions);
  protected readonly labels = ROLE_LABELS;
  private readonly router = inject(Router);
  private readonly document = inject(DOCUMENT);
  private readonly contextualAction = inject(ContextualActionService);
  private readonly route = inject(ActivatedRoute);
  /** `:tripId` está en una ruta superior. */
  private readonly tripId = toSignal(
    this.route.paramMap.pipe(
      map(
        () =>
          this.route.pathFromRoot.map((r) => r.snapshot.paramMap.get('tripId')).find(Boolean) ??
          null,
      ),
    ),
    { initialValue: null },
  );

  /** Un viaje del dispositivo no se comparte: no hay nada que preguntar a la API. */
  protected readonly inAccount = computed(() => {
    const id = this.tripId();
    return id !== null && this.access.roleIn(id) !== null;
  });
  protected readonly link = computed(() => {
    const token = this.store.token();
    return token && `${this.document.location.origin}/invitacion#${token}`;
  });
  protected readonly copied = signal(false);

  protected readonly inviteOpen = signal(false);
  protected readonly subject = signal<PersonWithAccess | null>(null);
  protected readonly roleOpen = signal(false);
  protected readonly roleOptions = (['owner', 'editor', 'viewer'] as const).map(roleOption);
  protected readonly memberOpen = signal(false);
  protected readonly memberOptions = computed(() =>
    (this.store.view()?.freeMembers ?? []).map(({ id, name }) => ({ value: id, label: name })),
  );
  protected readonly confirmOpen = signal(false);
  protected readonly question = signal<Question | null>(null);

  constructor() {
    effect(() => {
      const id = this.tripId();
      const canInvite = this.access.can('membership.manage');
      if (id && this.inAccount()) untracked(() => void this.store.open(id as TripId, canInvite));
    });
    effect((onCleanup) => {
      if (!this.inAccount() || !this.access.can('membership.manage')) return;
      onCleanup(
        this.contextualAction.register({
          scope: 'planner-access',
          label: 'Invitar',
          disabled: false,
          action: () => this.inviteOpen.set(true),
        }),
      );
    });
  }

  protected nameOf(person: PersonWithAccess): string {
    return person.name ?? 'Sin nombre';
  }

  protected memberName(id: string | null): string {
    return this.store.view()?.members.find((member) => member.id === id)?.name ?? 'un integrante';
  }

  protected askRole(person: PersonWithAccess): void {
    this.subject.set(person);
    this.roleOpen.set(true);
  }

  protected setRole(role: string): void {
    const person = this.subject();
    if (person) void this.store.changeRole(person, role as TripRole);
  }

  protected askMember(person: PersonWithAccess): void {
    this.subject.set(person);
    this.memberOpen.set(true);
  }

  protected setMember(memberId: string): void {
    const person = this.subject();
    if (!person) return;
    void (person.isMe
      ? this.store.linkMyself(person, memberId)
      : this.store.proposeLink(person, memberId));
  }

  /** Se confirma la ficha que está viendo: si otra persona la cambió, la API lo rechaza. */
  protected askConfirmLink(person: PersonWithAccess): void {
    const { pendingLink } = person;
    if (!pendingLink) return;
    const member = this.memberName(pendingLink.memberId);
    this.ask({
      title: `¿${this.nameOf(person)} es ${member}?`,
      description: pendingLink.verifiedEmail
        ? `Ha entrado con ${pendingLink.verifiedEmail}. Si confirmas, podrá ver y cambiar los datos personales de ${member}.`
        : `Su cuenta no tiene un correo verificado: pregúntale antes si es quien ha entrado. Si confirmas, podrá ver y cambiar los datos personales de ${member}.`,
      confirmLabel: 'Sí, confirmar',
      destructive: false,
      run: () => this.store.answerLink(person, pendingLink.memberId, 'confirm'),
    });
  }

  /** Rechazar no expulsa, y puede ser un desconocido: se ofrece a continuación, aparte. */
  protected async rejectLink(person: PersonWithAccess): Promise<void> {
    const { pendingLink } = person;
    if (!pendingLink) return;
    if (await this.store.answerLink(person, pendingLink.memberId, 'reject')) return;
    const current = this.store.view()?.people.find((p) => p.userId === person.userId);
    if (current)
      this.askExpel(
        current,
        'Has rechazado el vínculo, pero sigue viendo el viaje. Si le quitas el acceso, dejará de verlo.',
      );
  }

  protected askUnlink(person: PersonWithAccess): void {
    this.ask({
      title: `¿Desvincular a ${this.nameOf(person)} de ${this.memberName(person.memberId)}?`,
      description:
        'Conserva su acceso al viaje, pero deja de ver los datos personales de esa ficha.',
      confirmLabel: 'Desvincular',
      destructive: true,
      run: () => this.store.unlink(person),
    });
  }

  protected askExpel(person: PersonWithAccess, before = 'Dejará de ver el viaje.'): void {
    this.ask({
      title: `¿Quitar el acceso a ${this.nameOf(person)}?`,
      description: `${before} Lo que registró y su ficha de integrante se quedan.`,
      confirmLabel: 'Quitar acceso',
      destructive: true,
      run: () => this.store.expel(person),
    });
  }

  protected askLeave(): void {
    this.ask({
      title: '¿Salir del viaje?',
      description:
        'Dejarás de verlo en tu cuenta. Para volver, alguien que lo organice tendrá que invitarte.',
      confirmLabel: 'Salir del viaje',
      destructive: true,
      run: async () => {
        if (await this.store.leave()) await this.router.navigateByUrl('/viajes');
      },
    });
  }

  protected askRevoke(invitation: PendingInvitation): void {
    this.ask({
      title: '¿Revocar la invitación?',
      description: 'Su enlace dejará de valer.',
      confirmLabel: 'Revocar',
      destructive: true,
      run: () => this.store.revoke(invitation),
    });
  }

  protected answer(): void {
    void this.question()?.run();
  }

  protected async copy(link: string): Promise<void> {
    try {
      await this.document.defaultView?.navigator.clipboard.writeText(link);
      this.copied.set(true);
    } catch {
      // Sin permiso para el portapapeles: el enlace está a la vista y se puede seleccionar.
      this.copied.set(false);
    }
  }

  protected closeLink(): void {
    this.store.token.set(null);
    this.copied.set(false);
  }

  private ask(question: Question): void {
    this.question.set(question);
    this.confirmOpen.set(true);
  }
}
