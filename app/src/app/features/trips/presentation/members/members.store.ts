import { AccountTrips } from '@/shared/kernel/application/account-trips';
import {
  GetMemberPersonalDataQuery,
  type MemberPersonalData,
} from '../../application/get-member-personal-data.query';
import { computed, inject, Injectable, signal } from '@angular/core';
import type { DomainError } from '@/shared/kernel/domain/domain-error';
import type { MemberId, OriginId, TripId } from '@/shared/kernel/domain/ids';
import type { GeoPoint } from '@/shared/kernel/domain/geo-point';
import { normalizeForComparison } from '@/shared/kernel/domain/text';
import type { Result } from '@/shared/kernel/domain/result';
import { TripCitySearch, type CitySearchResponse } from '../../application/city-search';
import { GetTripQuery } from '../../application/get-trip.query';
import { AddOrigin } from '../../application/origin.use-cases';
import { RouteStopsReader, type RouteStopOption } from '../../application/route-stops-reader';
import {
  AddMember,
  ConfigureMemberFields,
  DeactivateMember,
  RemoveMember,
  SetMemberStatus,
  UpdateMember,
} from '../../application/member.use-cases';
import type {
  AttendanceStatus,
  Member,
  MemberFieldsConfig,
  PersonalData,
} from '../../domain/member';
import { LIVES_AT_DESTINATION } from '../../domain/member';
import type { Origin } from '../../domain/origin';
import type { MemberInput, Trip } from '../../domain/trip';
import { tripErrorMessage } from '../trip-messages';
import { STATUS_LABELS } from './member-labels';

type LoadState = 'loading' | 'ready' | 'missing' | 'error';

/**
 * Estado de la pantalla de Integrantes (TV1-029, P11) con Signals. Solo invoca casos de uso. Los
 * cambios se encadenan para que dos clics seguidos no choquen al guardar (O2).
 */
export interface SuggestedOriginPill {
  readonly id: OriginId | typeof LIVES_AT_DESTINATION;
  readonly label: string;
  readonly count: number;
  readonly isMajority: boolean;
}

/**
 * Calcula los orígenes activos del viaje ordenados por frecuencia entre integrantes activos,
 * marcando el mayoritario para sugerirlo en un toque al crear un integrante.
 */
export function suggestGroupOrigins(
  members: readonly Member[],
  origins: readonly Origin[],
  destinationName: string,
): readonly SuggestedOriginPill[] {
  const counts = new Map<OriginId | typeof LIVES_AT_DESTINATION, number>();
  for (const m of members) {
    if (m.status === 'inactive' || !m.livesIn) continue;
    counts.set(m.livesIn, (counts.get(m.livesIn) ?? 0) + 1);
  }
  const list: Omit<SuggestedOriginPill, 'isMajority'>[] = [];
  for (const origin of origins) {
    const count = counts.get(origin.id) ?? 0;
    if (count > 0) list.push({ id: origin.id, label: origin.name, count });
  }
  const destCount = counts.get(LIVES_AT_DESTINATION) ?? 0;
  if (destCount > 0) {
    list.push({
      id: LIVES_AT_DESTINATION,
      label: destinationName || 'El destino',
      count: destCount,
    });
  }
  list.sort((a, b) => b.count - a.count);
  const topCount = list[0]?.count ?? 0;
  return list.map((item, i) => ({
    ...item,
    isMajority: i === 0 && topCount > 0,
  }));
}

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
  private readonly addOrigin = inject(AddOrigin, { optional: true });
  private readonly citySearch = inject(TripCitySearch, { optional: true });

  private readonly personalData = inject(GetMemberPersonalDataQuery, { optional: true });
  private readonly accounts = inject(AccountTrips, { optional: true });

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
  /** Orígenes ya usados en el viaje ordenados por frecuencia (para sugerencia de 1 toque). */
  readonly suggestedOrigins = computed(() =>
    suggestGroupOrigins(this.members(), this.origins(), this.stops()[0]?.name ?? ''),
  );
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

  /** El viaje está en la cuenta: los datos personales no vienen con él. */
  inAccount(): boolean {
    return this.trip() !== null && (this.accounts?.has(this.trip()!.id) ?? false);
  }

  /** Datos personales de una ficha. Solo tras leerlos un campo vacío significa «bórralo». */
  async readPersonalData(memberId: MemberId): Promise<MemberPersonalData> {
    if (!this.tripId || !this.personalData) return { kind: 'failed' };
    return this.personalData.execute(this.tripId, memberId);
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

  /** Cambia solo los datos personales: la ficha va igual, así que no se envía. */
  savePersonalData(member: Member, personalData: PersonalData): Promise<string | null> {
    return this.run(
      (tripId) =>
        this.updateMember.execute({
          tripId,
          memberId: member.id,
          member: {
            name: member.name,
            role: member.role,
            livesIn: member.livesIn,
            itinerary: member.itinerary,
            personalData,
          },
        }),
      () => 'Tus datos se han guardado',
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

  async searchCities(query: string, scope: 'popular' | 'world'): Promise<CitySearchResponse> {
    if (!this.citySearch || !query.trim()) {
      return { scope, status: 'idle', results: [] };
    }
    return this.citySearch.search(query, scope);
  }

  /**
   * Busca un origen existente por nombre normalizado o lo crea con sus coordenadas reales.
   * Garantiza una única fuente de verdad sin duplicados por escritura.
   */
  async ensureOrigin(place: {
    readonly name: string;
    readonly countryNameEs: string;
    readonly point: GeoPoint | null;
  }): Promise<OriginId | null> {
    const key = normalizeForComparison(place.name);
    const existing = this.origins().find((o) => normalizeForComparison(o.name) === key);
    if (existing) return existing.id;
    const tripId = this.tripId;
    if (!tripId || !this.addOrigin) return null;
    const res = await this.addOrigin.execute({
      tripId,
      name: place.name,
      countryName: place.countryNameEs,
      point: place.point,
    });
    if (!res.ok) {
      this.error.set(tripErrorMessage(res.error));
      return null;
    }
    this.trip.set(res.value.trip);
    return res.value.originId;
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
