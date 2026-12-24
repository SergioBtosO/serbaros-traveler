import { inject, Injectable, signal } from '@angular/core';
import type { DomainError } from '@/shared/kernel/domain/domain-error';
import type { TripId } from '@/shared/kernel/domain/ids';
import type { Result } from '@/shared/kernel/domain/result';
import type { TripRole } from '@/shared/kernel/domain/trip-permissions';
import {
  TripAccessGateway,
  type InvitedRole,
  type PendingInvitation,
  type PersonWithAccess,
} from '../application/access-ports';
import { GetTripAccessQuery, type TripAccessView } from '../application/trip-access';

const LINK_LOST =
  'La invitación se creó, pero su enlace no llegó y no se puede recuperar. Revócala y crea otra.';

/** Estado de «Accesos» (TV2-021) con Signals. Tras cada cambio, salga bien o mal, vuelve a leer la lista. */
@Injectable()
export class AccessStore {
  private readonly getAccess = inject(GetTripAccessQuery);
  private readonly gateway = inject(TripAccessGateway);
  private tripId: TripId | null = null;
  private canInvite = false;
  private reading = 0;

  readonly state = signal<'loading' | 'ready' | 'error'>('loading');
  readonly view = signal<TripAccessView | null>(null);
  readonly error = signal<string | null>(null);
  readonly announcement = signal('');
  readonly busy = signal(false);
  /** Token recién creado: solo se puede ver ahora. */
  readonly token = signal<string | null>(null);

  async open(tripId: TripId, canInvite: boolean): Promise<void> {
    if (this.tripId !== tripId) {
      this.view.set(null);
      this.token.set(null);
      this.error.set(null);
      this.announcement.set('');
    }
    this.tripId = tripId;
    this.canInvite = canInvite;
    if (!canInvite) this.token.set(null);
    await this.reload();
  }

  async reload(): Promise<void> {
    const { tripId } = this;
    if (!tripId) return;
    const reading = ++this.reading;
    if (!this.view()) this.state.set('loading');
    const view = await this.getAccess.execute(tripId, this.canInvite).catch(() => null);
    if (reading !== this.reading) return;
    this.view.set(view);
    this.state.set(view ? 'ready' : 'error');
  }

  changeRole(person: PersonWithAccess, role: TripRole): Promise<string | null> {
    return this.run(
      (id) => this.gateway.changeRole(id, person, role),
      'Gestión del viaje cambiada',
    );
  }

  expel(person: PersonWithAccess): Promise<string | null> {
    return this.run((id) => this.gateway.expel(id, person), 'Ya no tiene acceso al viaje');
  }

  proposeLink(person: PersonWithAccess, memberId: string): Promise<string | null> {
    return this.run(
      (id) => this.gateway.proposeLink(id, person, memberId),
      'Comprueba su correo antes de confirmar',
    );
  }

  answerLink(
    person: PersonWithAccess,
    memberId: string,
    answer: 'confirm' | 'reject',
  ): Promise<string | null> {
    return this.run(
      (id) => this.gateway.answerLink(id, person, memberId, answer),
      answer === 'confirm' ? 'Integrante confirmado' : 'Vínculo rechazado',
    );
  }

  unlink(person: PersonWithAccess): Promise<string | null> {
    return this.run((id) => this.gateway.unlink(id, person), 'Integrante desvinculado');
  }

  linkMyself(me: PersonWithAccess, memberId: string): Promise<string | null> {
    return this.run((id) => this.gateway.linkMyself(id, me, memberId), 'Integrante guardado');
  }

  revoke(invitation: PendingInvitation): Promise<string | null> {
    this.token.set(null);
    return this.run((id) => this.gateway.revoke(id, invitation), 'Invitación revocada');
  }

  async invite(role: InvitedRole, memberId: string | null): Promise<string | null> {
    this.token.set(null);
    let token: string | null = null;
    const error = await this.run(async (id) => {
      const result = await this.gateway.invite(id, role, memberId);
      if (result.ok) token = result.value;
      return result;
    }, 'Invitación creada');
    if (error) return error;
    this.token.set(token);
    if (!token) this.error.set(LINK_LOST);
    return null;
  }

  /** Devuelve si ha salido. No se vuelve a leer: el viaje ya no es visible. */
  async leave(): Promise<boolean> {
    const { tripId } = this;
    if (!tripId || this.busy()) return false;
    this.busy.set(true);
    try {
      const result = await this.gateway.leave(tripId);
      this.error.set(result.ok ? null : result.error.message);
      return result.ok;
    } finally {
      this.busy.set(false);
    }
  }

  private async run(
    command: (tripId: TripId) => Promise<Result<unknown, DomainError>>,
    done: string,
  ): Promise<string | null> {
    const { tripId } = this;
    if (!tripId || this.busy()) return null;
    this.busy.set(true);
    try {
      const result = await command(tripId);
      const error = result.ok ? null : result.error.message;
      this.error.set(error);
      this.announcement.set(result.ok ? done : '');
      await this.reload();
      return error;
    } finally {
      this.busy.set(false);
    }
  }
}
