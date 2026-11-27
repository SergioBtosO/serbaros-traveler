import { computed, inject, Injectable, signal } from '@angular/core';
import type { DomainError } from '@/shared/kernel/domain/domain-error';
import type { MemberId, TripId } from '@/shared/kernel/domain/ids';
import type { Result } from '@/shared/kernel/domain/result';
import { GetTripQuery } from '../../application/get-trip.query';
import { RouteStopsReader, type RouteStopOption } from '../../application/route-stops-reader';
import {
  AddMember,
  ConfigureMemberFields,
  DeactivateMember,
  RemoveMember,
  SetMemberStatus,
  UpdateMember,
} from '../../application/member.use-cases';
import type { AttendanceStatus, Member, MemberFieldsConfig } from '../../domain/member';
import type { MemberInput, Trip } from '../../domain/trip';
import { tripErrorMessage } from '../trip-messages';
import { STATUS_LABELS } from './member-labels';

type LoadState = 'loading' | 'ready' | 'missing' | 'error';

/**
 * Estado de la pantalla de Integrantes (TV1-029, P11) con Signals. Solo invoca casos de uso. Los
 * cambios se encadenan para que dos clics seguidos no choquen al guardar (O2).
 */
@Injectable()
export class MembersStore {
  private readonly getTrip = inject(GetTripQuery);
  private readonly addMember = inject(AddMember);
  private readonly updateMember = inject(UpdateMember);
  private readonly setMemberStatus = inject(SetMemberStatus);
  private readonly deactivateMember = inject(DeactivateMember);
  private readonly removeMember = inject(RemoveMember);
  private readonly configureFields = inject(ConfigureMemberFields);
  private readonly routeStops = inject(RouteStopsReader);

  private tripId: TripId | null = null;
  private queue: Promise<unknown> = Promise.resolve();

  private readonly trip = signal<Trip | null>(null);
  readonly state = signal<LoadState>('loading');
  readonly announcement = signal('');
  readonly error = signal<string | null>(null);

  readonly members = computed(() => this.trip()?.members ?? []);
  readonly origins = computed(() => this.trip()?.origins ?? []);
  /** Paradas de la ruta de agenda (C2), para el recorrido de cada persona (C11). */
  readonly stops = signal<readonly RouteStopOption[]>([]);
  readonly fieldsConfig = computed(() => this.trip()?.fieldsConfig ?? null);
  readonly membersMax = computed(() => this.trip()?.definition.membersMax ?? 0);
  /** Integrantes activos (los de baja no cuentan para el máximo, RN-03). */
  readonly activeCount = computed(
    () => this.members().filter((m) => m.status !== 'inactive').length,
  );
  /** Resumen (legacy `members-panel-summary`): confirmados, pendientes y, si hay, de baja. */
  readonly summary = computed(() => {
    const count = (status: Member['status']) =>
      this.members().filter((m) => m.status === status).length;
    const parts = [`${count('confirmed')} confirmados`, `${count('pending')} pendientes`];
    if (count('inactive')) parts.push(`${count('inactive')} de baja`);
    return parts.join(' • ');
  });

  async open(tripId: TripId): Promise<void> {
    this.tripId = tripId;
    this.state.set('loading');
    this.error.set(null);
    void this.routeStops.agendaStops(tripId).then(
      (stops) => this.tripId === tripId && this.stops.set(stops),
      () => undefined,
    );
    try {
      const trip = await this.getTrip.execute(tripId);
      if (this.tripId !== tripId) return;
      this.trip.set(trip);
      this.state.set(trip ? 'ready' : 'missing');
    } catch {
      if (this.tripId === tripId) this.state.set('error');
    }
  }

  /** Añade o edita. Devuelve el error traducido para el formulario, o `null` si se guardó. */
  save(memberId: MemberId | null, member: MemberInput): Promise<string | null> {
    return this.run(
      (tripId) =>
        memberId
          ? this.updateMember.execute({ tripId, memberId, member })
          : this.addMember
              .execute({ tripId, member })
              .then((r) => (r.ok ? { ok: true as const, value: r.value.trip } : r)),
      () => `${member.name.trim()} ${memberId ? 'actualizado' : 'añadido al viaje'}`,
    );
  }

  /** Alterna confirmado ↔ pendiente (legacy `data-ws-trv-toggle`). */
  toggleStatus(member: Member): Promise<string | null> {
    const status: AttendanceStatus = member.status === 'confirmed' ? 'pending' : 'confirmed';
    return this.setStatus(member, status);
  }

  /** Reactiva a un integrante de baja (D-32) como pendiente: luego puede pasar a confirmado. */
  reactivate(member: Member): Promise<string | null> {
    return this.setStatus(member, 'pending', `${member.name} reactivado como Pendiente`);
  }

  deactivate(member: Member): Promise<string | null> {
    return this.run(
      (tripId) => this.deactivateMember.execute({ tripId, memberId: member.id }),
      () => `${member.name} dado de baja: conserva su historial y sus grupos`,
    );
  }

  remove(member: Member): Promise<string | null> {
    return this.run(
      (tripId) => this.removeMember.execute({ tripId, memberId: member.id }),
      () => `${member.name} eliminado del viaje`,
    );
  }

  configure(config: MemberFieldsConfig): Promise<string | null> {
    return this.run(
      (tripId) => this.configureFields.execute({ tripId, config }),
      () => 'Datos solicitados guardados',
    );
  }

  private setStatus(
    member: Member,
    status: AttendanceStatus,
    message = `${member.name} marcado como ${STATUS_LABELS[status]}`,
  ): Promise<string | null> {
    return this.run(
      (tripId) => this.setMemberStatus.execute({ tripId, memberId: member.id, status }),
      () => message,
    );
  }

  /** Encadena el comando, aplica el viaje que devuelve y anuncia el cambio, o devuelve el error. */
  private run(
    command: (tripId: TripId) => Promise<Result<Trip, DomainError>>,
    announce: () => string,
  ): Promise<string | null> {
    const next = this.queue.then(async () => {
      const tripId = this.tripId;
      if (!tripId) return null;
      const result = await command(tripId);
      if (this.tripId !== tripId) return null;
      if (!result.ok) {
        const message = tripErrorMessage(result.error);
        this.error.set(message);
        return message;
      }
      this.error.set(null);
      this.trip.set(result.value);
      this.announcement.set(announce());
      return null;
    });
    this.queue = next.catch(() => undefined);
    return next;
  }
}
