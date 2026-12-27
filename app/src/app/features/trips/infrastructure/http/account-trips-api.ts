import type { AccountTrips } from '@/shared/kernel/application/account-trips';
import type { TripAccesses } from '@/shared/kernel/application/trip-accesses';
import type { UploadedTrips } from '@/shared/kernel/application/uploaded-trips';
import type { ActivityEntry } from '@/shared/kernel/domain/activity';
import { domainError, type DomainError } from '@/shared/kernel/domain/domain-error';
import type { GroupId, MemberId, OriginId, TripId } from '@/shared/kernel/domain/ids';
import { err, ok, type Result } from '@/shared/kernel/domain/result';
import type { AccountApi } from '@/shared/infrastructure/http/account-api';
import type { ErrorContext } from '@/shared/infrastructure/http/account-errors';
import { FILE_PROBLEMS, type AccountFiles } from '@/shared/infrastructure/http/account-files';
import { ApiError } from '@/shared/infrastructure/http/api-error';
import { LastSeen } from '@/shared/infrastructure/http/last-seen';
import type { Schemas } from '@/shared/infrastructure/http/traveler-api';
import type { SaveGroup } from '../../application/group.use-cases';
import type {
  AddMember,
  ConfigureMemberFields,
  UpdateMember,
  SetMemberStatus,
} from '../../application/member.use-cases';
import type { AddOrigin, SetResidents, UpdateOrigin } from '../../application/origin.use-cases';
import { COPY_SUFFIX } from '../../application/duplicate-trip.use-case';
import type { SetTripCover } from '../../application/set-trip-cover.use-case';
import { TRIP_ERRORS } from '../../application/trip-errors';
import type { UpdateTripDefinition } from '../../application/update-trip-definition.use-case';
import {
  cleanPersonalData,
  DEFAULT_MEMBER_FIELDS_CONFIG,
  validateMemberData,
  type PersonalData,
} from '../../domain/member';
import type { Trip } from '../../domain/trip';
import {
  createTripDefinition,
  type BudgetGoal,
  type TripDefinitionInput,
} from '../../domain/trip-definition';
import {
  fromDefinition,
  fromOptionalResidence,
  fromPersonalData,
  fromResidence,
  toActivity,
  toPersonalData,
  toTrip,
} from './trip-mapping';

type Input<T extends { execute(...args: never[]): unknown }> = Parameters<T['execute']>[0];
type Outcome<T> = Promise<Result<T, DomainError>>;
type Send = (at: {
  readonly version: number;
  readonly path: { readonly tripId: TripId };
}) => Promise<Schemas['Trip']>;

const ERRORS: ErrorContext = {
  conflict: TRIP_ERRORS.conflict,
  missing: TRIP_ERRORS.conflict,
  codes: FILE_PROBLEMS,
};
const DUPLICATE: ErrorContext = {
  conflict: TRIP_ERRORS.conflict,
  missing: TRIP_ERRORS.notFound,
  codes: {
    COLLECTION_LIMIT_REACHED: () =>
      domainError(
        'ACCOUNT_COPY_NO_SPACE',
        'No cabe otra copia: tu cuenta ha llegado al máximo de viajes o de espacio para archivos.',
      ),
    STORAGE_UNAVAILABLE: () =>
      domainError(
        'ACCOUNT_COPY_FILES_UNAVAILABLE',
        'Ahora no se pueden copiar los archivos del viaje, así que no se ha duplicado. Inténtalo más tarde.',
      ),
  },
};
const TITLE_MAX = 200;
/** El servidor copia los adjuntos antes de responder. */
const DUPLICATE_TIMEOUT_MS = 120_000;

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);
const plainGoal = (goal: BudgetGoal | null) =>
  goal && {
    scope: goal.scope,
    amount: { amountMinor: goal.amount.amountMinor, currency: goal.amount.currency },
  };

/** Viajes de la cuenta: definición, integrantes, orígenes, grupos y bitácora. */
export class AccountTripsApi {
  private readonly trips = new LastSeen<Trip>();
  private readonly personal = new LastSeen<PersonalData>();
  /** Su portada está por llegar (subida única), y que llegue no cambia la versión del viaje. */
  private readonly awaitingCover = new Set<string>();

  constructor(
    private readonly api: AccountApi,
    private readonly files: AccountFiles,
    private readonly accounts: AccountTrips,
    private readonly accesses: TripAccesses,
    private readonly uploads: UploadedTrips | null = null,
  ) {}

  // ------------------------------------------------------------ lecturas

  get(tripId: TripId): Promise<Trip | null> {
    return this.api.query(tripId, () => this.load(tripId));
  }

  /**
   * Viajes del dispositivo y de la cuenta. Si la cuenta falla, los del dispositivo siguen ahí y el fallo
   * se avisa por `AccountTrips` (lo hace `AccountApi`). Solo se vuelve a pedir lo que ha cambiado.
   */
  async listWith(local: () => Promise<readonly Trip[]>): Promise<readonly Trip[]> {
    if (!this.accounts.signedIn()) return local();
    let remote: readonly Trip[] = [];
    try {
      const summaries = await this.api.readAll('/trips', {});
      this.api.readTogether(summaries.map(({ id }) => id));
      remote = (
        await Promise.all(
          summaries.map(({ id, version, myRole }) => {
            // El rol puede cambiar sin que suba la versión del viaje.
            this.accesses.note(id, myRole);
            const seen = this.trips.get(id);
            const current = seen && (seen.version ?? 0) >= version && !this.awaitingCover.has(id);
            return current ? seen.value : this.get(id as TripId);
          }),
        )
      ).filter((trip) => trip !== null);
      this.accounts.listed(remote.map((trip) => trip.id));
      this.api.keepCopies(summaries.map(({ id }) => id));
    } catch (cause) {
      if (!(cause instanceof ApiError)) throw cause;
    }
    if (this.api.copying()) remote = await this.copied();
    const own = await local();
    if (!this.api.copying()) {
      await Promise.all([this.findGone(own, remote), this.settleUploads(remote)]);
    }
    return [...own.filter((trip) => !this.accounts.has(trip.id)), ...remote];
  }

  /**
   * Un viaje subido (TV2-023) también está aquí, escondido detrás del de la cuenta. Si ya no sale en la
   * lista, se pregunta por él: solo si la cuenta responde que no existe vuelve a verse el original. Que
   * falte no basta, porque pudo crearse después de pedir la lista.
   */
  /** Un envío que se quedó sin respuesta y sí llegó: el original pasa a ser de solo lectura (TV2-023). */
  private async settleUploads(remote: readonly Trip[]): Promise<void> {
    for (const { id } of remote.filter((trip) => this.uploads?.state(trip.id) === 'sending')) {
      try {
        await this.api.read('/trip-imports/{tripId}', { path: { tripId: id } });
        await this.uploads?.note(id, 'uploaded');
      } catch (cause) {
        if (!(cause instanceof ApiError)) throw cause;
        // Está en la cuenta porque lo subió otra persona.
        if (cause.status === 404) await this.uploads?.notSent(id);
      }
    }
  }

  private async findGone(own: readonly Trip[], remote: readonly Trip[]): Promise<void> {
    const listed = new Set(remote.map((trip) => trip.id));
    const hidden = own.filter((trip) => this.accounts.has(trip.id) && !listed.has(trip.id));
    await Promise.all(
      hidden.map(({ id }) =>
        this.get(id).catch((cause: unknown) => {
          if (!(cause instanceof ApiError)) throw cause;
          return null;
        }),
      ),
    );
  }

  /** Sin conexión: los que tienen copia para la lista. Uno que falle no esconde los demás. */
  private async copied(): Promise<readonly Trip[]> {
    const ids = await this.api.listableCopies();
    const trips = await Promise.all(
      ids.map((id) =>
        this.get(id as TripId).catch((cause: unknown) => {
          if (!(cause instanceof ApiError)) throw cause;
          return null;
        }),
      ),
    );
    return trips.filter((trip) => trip !== null);
  }

  async activity(tripId: TripId): Promise<readonly ActivityEntry[]> {
    const entries = await this.api.query(tripId, () =>
      this.api.readAll('/trips/{tripId}/activity', { path: { tripId } }),
    );
    return entries.map((entry) => toActivity(tripId, entry));
  }

  /**
   * Datos personales de un integrante. La ficha tiene que leerlos con esto antes de editarlos: solo
   * entonces un campo vacío significa «bórralo».
   */
  personalData(tripId: TripId, memberId: MemberId): Promise<PersonalData> {
    return this.api.query(tripId, async () => {
      const { version, data } = await this.readPersonal(tripId, memberId);
      return this.personal.note(memberId, version, data);
    });
  }

  // ------------------------------------------------------------ viaje

  /** Lo crea la cuenta con su primera ruta. */
  async create(
    definition: TripDefinitionInput,
    organizer: string | null,
  ): Promise<Result<Trip, DomainError>> {
    const valid = createTripDefinition(definition);
    if (!valid.ok) return valid;
    // La portada se envía aparte, con `setCover`.
    if (valid.value.cover) throw new Error('Un viaje nuevo de la cuenta se crea sin portada');
    return this.api.command('nuevo', ERRORS, async () => {
      const { data } = await this.api.create('/trips', 3, ([id, firstRouteId, memberId]) => ({
        body: {
          id,
          firstRouteId,
          definition: fromDefinition(valid.value),
          budgetGoal: plainGoal(valid.value.budgetGoal),
          organizer: organizer ? { memberId, name: organizer } : null,
        },
      }));
      return ok(this.note(data));
    });
  }

  /**
   * La API separa la meta de la definición, así que cambiar las dos cosas son dos peticiones. Primero va
   * la definición; si la meta falla después, el error se ve y la definición ya está guardada.
   */
  updateDefinition: UpdateTripDefinition['execute'] = async (input) => {
    const { tripId, expectedVersion } = input;
    const valid = createTripDefinition(input.definition);
    if (!valid.ok) return valid;
    return this.api.command(tripId, ERRORS, async () => {
      const before = (await this.seen(tripId)).value;
      if (before.meta.version !== expectedVersion) return err(TRIP_ERRORS.conflict());
      // La portada solo se cambia con `setCover`: si no coincide, lo que había delante era otra cosa.
      if (!same(valid.value.cover, before.definition.cover)) return err(TRIP_ERRORS.conflict());
      let trip = before;
      let goalConversion: Schemas['GoalConversion'] | null = null;
      if (!same(fromDefinition(valid.value), fromDefinition(before.definition))) {
        const updated = await this.api.change('put', '/trips/{tripId}/definition', {
          path: { tripId },
          version: expectedVersion,
          body: fromDefinition(valid.value),
        });
        trip = this.note(updated.trip);
        goalConversion = updated.goalConversion;
      }
      const goal = plainGoal(valid.value.budgetGoal);
      const previous = plainGoal(before.definition.budgetGoal);
      // Si no la han tocado, la conversión a la moneda nueva ya la ha hecho el servidor.
      if (!same(goal, previous)) {
        trip = this.note(
          await this.api.change('put', '/trips/{tripId}/budget-goal', {
            path: { tripId },
            version: trip.meta.version,
            body: { goal },
          }),
        );
        goalConversion = null;
      }
      return ok({
        trip,
        baseCurrencyChanged: trip.definition.baseCurrency !== before.definition.baseCurrency,
        goalConversion,
      });
    });
  };

  setCover: SetTripCover['execute'] = async ({ tripId, expectedVersion, cover }) => {
    let fileId: string | null = null;
    if (cover) {
      const sent = await this.files.upload(tripId, 'cover', cover);
      if (!sent.ok) return sent;
      fileId = sent.value.fileId;
    }
    const saved = await this.api.command(tripId, ERRORS, async () =>
      ok(
        this.note(
          await this.api.change('put', '/trips/{tripId}/cover', {
            path: { tripId },
            version: expectedVersion,
            body: { fileId },
          }),
        ),
      ),
    );
    if (cover && saved.ok) this.files.forget(cover);
    return saved;
  };

  /** Una copia nueva en la misma cuenta, con sus adjuntos. Los accesos no se copian (`D-89`). */
  duplicate(tripId: TripId): Outcome<Trip> {
    return this.api.command(tripId, DUPLICATE, async () => {
      const { title } = (await this.seen(tripId)).value.definition;
      const copyTitle = [...(title || 'Viaje')].slice(0, TITLE_MAX - COPY_SUFFIX.length).join('');
      const { data } = await this.api.create(
        '/trips/{tripId}/duplicate',
        1,
        ([newTripId]) => ({
          path: { tripId },
          // Como en el dispositivo. Quien no administra el viaje solo copia su propia ficha.
          body: { newTripId, title: copyTitle + COPY_SUFFIX, includePersonalData: true },
        }),
        DUPLICATE_TIMEOUT_MS,
      );
      return ok(this.note(data));
    });
  }

  delete(tripId: TripId): Outcome<void> {
    return this.api.command(tripId, ERRORS, async () => {
      const { version } = await this.seen(tripId);
      await this.api.change('delete', '/trips/{tripId}', { path: { tripId }, version });
      this.trips.forget(tripId);
      return ok(undefined);
    });
  }

  clearActivity(tripId: TripId): Promise<void> {
    return this.api.query(tripId, () =>
      this.api.change('delete', '/trips/{tripId}/activity', { path: { tripId } }),
    );
  }

  // ------------------------------------------------------------ integrantes

  addMember = ({ tripId, member }: Input<AddMember>): ReturnType<AddMember['execute']> => {
    const valid = validateMemberData(member.name, member.personalData ?? {}, NO_REQUIRED_FIELDS);
    if (!valid.ok) return Promise.resolve(valid);
    return this.api.command(tripId, ERRORS, async () => {
      const { version } = await this.seen(tripId);
      const personal = valid.value.personalData;
      const { data, ids } = await this.api.create('/trips/{tripId}/members', 1, ([id]) => ({
        path: { tripId },
        version,
        body: {
          id,
          name: valid.value.name,
          ...(member.role ? { role: member.role } : {}),
          ...(member.status ? { status: member.status } : {}),
          ...(member.livesIn !== undefined
            ? { livesIn: fromOptionalResidence(member.livesIn) }
            : {}),
          ...(member.itinerary ? { itinerary: member.itinerary } : {}),
          ...(Object.keys(personal).length ? { personalData: fromPersonalData(personal) } : {}),
        },
      }));
      return ok({ trip: this.note(data), memberId: ids[0] as MemberId });
    });
  };

  /** Ficha, asistencia y datos personales son tres recursos: solo se envía lo que ha cambiado. */
  updateMember = ({ tripId, memberId, member }: Input<UpdateMember>): Outcome<Trip> => {
    const valid = validateMemberData(member.name, member.personalData ?? {}, NO_REQUIRED_FIELDS);
    if (!valid.ok) return Promise.resolve(valid);
    return this.api.command(tripId, ERRORS, async () => {
      const path = { tripId, memberId };
      let trip = (await this.seen(tripId)).value;
      const current = trip.members.find((m) => m.id === memberId);
      if (!current) return err(domainError('MEMBER_NOT_FOUND', 'El integrante no existe'));
      if (member.status && current.status === 'inactive') {
        return err(domainError('MEMBER_INACTIVE', 'El integrante está de baja'));
      }
      const before = {
        name: current.name,
        role: current.role,
        color: current.color,
        livesIn: fromOptionalResidence(current.livesIn),
        itinerary: current.itinerary,
      };
      const body = {
        name: valid.value.name,
        role: member.role ?? current.role,
        color: current.color,
        livesIn: fromOptionalResidence(
          member.livesIn === undefined ? current.livesIn : member.livesIn,
        ),
        itinerary: member.itinerary ?? current.itinerary,
      };
      if (!same(before, body)) {
        trip = this.note(
          await this.api.change('put', '/trips/{tripId}/members/{memberId}', {
            path,
            version: trip.meta.version,
            body,
          }),
        );
      }
      if (member.status && member.status !== current.status) {
        trip = this.note(await this.putStatus(path, trip.meta.version, member.status));
      }
      if (member.personalData) await this.savePersonal(path, valid.value.personalData);
      return ok(trip);
    });
  };

  setMemberStatus = ({ tripId, memberId, status }: Input<SetMemberStatus>): Outcome<Trip> =>
    this.edit(tripId, ({ version }) => this.putStatus({ tripId, memberId }, version, status));

  deactivateMember = (input: { tripId: TripId; memberId: MemberId }): Outcome<Trip> =>
    this.edit(input.tripId, ({ version }) =>
      this.api.change('post', '/trips/{tripId}/members/{memberId}/deactivate', {
        path: input,
        version,
      }),
    );

  removeMember = (input: { tripId: TripId; memberId: MemberId }): Outcome<Trip> =>
    this.edit(input.tripId, ({ version }) =>
      this.api.change('delete', '/trips/{tripId}/members/{memberId}', { path: input, version }),
    );

  configureFields = ({ tripId, config }: Input<ConfigureMemberFields>): Outcome<Trip> =>
    this.edit(tripId, (at) =>
      this.api.change('put', '/trips/{tripId}/member-fields', { ...at, body: config }),
    );

  // ------------------------------------------------------------ orígenes y grupos

  addOrigin = ({ tripId, name, countryName, point }: Input<AddOrigin>) =>
    this.api.command(tripId, ERRORS, async () => {
      const { version } = await this.seen(tripId);
      const { data, ids } = await this.api.create('/trips/{tripId}/origins', 1, ([id]) => ({
        path: { tripId },
        version,
        body: { id, name, countryName, point },
      }));
      return ok({ trip: this.note(data), originId: ids[0] as OriginId });
    });

  updateOrigin = ({ tripId, originId, preferences }: Input<UpdateOrigin>): Outcome<Trip> =>
    this.edit(tripId, ({ version }) =>
      this.api.change('put', '/trips/{tripId}/origins/{originId}', {
        path: { tripId, originId },
        version,
        body: { preferences },
      }),
    );

  removeOrigin = (input: { tripId: TripId; originId: OriginId }): Outcome<Trip> =>
    this.edit(input.tripId, ({ version }) =>
      this.api.change('delete', '/trips/{tripId}/origins/{originId}', { path: input, version }),
    );

  setResidents = ({ tripId, residence, memberIds }: Input<SetResidents>): Outcome<Trip> =>
    this.edit(tripId, (at) =>
      this.api.change('put', '/trips/{tripId}/residents', {
        ...at,
        body: { residence: fromResidence(residence), memberIds },
      }),
    );

  /** El id lo pone la app y `PUT` es repetible, así que un grupo nuevo no necesita clave. */
  saveGroup = (input: Input<SaveGroup>, newId: () => string): ReturnType<SaveGroup['execute']> => {
    const { tripId, name, types, memberIds } = input;
    const groupId = input.groupId ?? (newId() as GroupId);
    return this.api.command(tripId, ERRORS, async () => {
      const { version } = await this.seen(tripId);
      const saved = await this.api.change('put', '/trips/{tripId}/groups/{groupId}', {
        path: { tripId, groupId },
        version,
        body: { name, types, memberIds },
      });
      return ok({ trip: this.note(saved.trip), merged: saved.merged });
    });
  };

  removeGroup = (input: { tripId: TripId; groupId: GroupId }): Outcome<Trip> =>
    this.edit(input.tripId, ({ version }) =>
      this.api.change('delete', '/trips/{tripId}/groups/{groupId}', { path: input, version }),
    );

  // ------------------------------------------------------------ apoyo

  private note(value: Schemas['Trip']): Trip {
    this.accounts.listed([value.id]);
    this.accesses.note(value.id, value.myAccess.role, value.myAccess.memberId);
    if (value.cover?.status === 'pending') this.awaitingCover.add(value.id);
    else this.awaitingCover.delete(value.id);
    return this.trips.note(value.id, value.version, toTrip(value));
  }

  private async load(tripId: TripId): Promise<Trip | null> {
    try {
      return this.note(await this.api.read('/trips/{tripId}', { path: { tripId } }));
    } catch (cause) {
      if (!(cause instanceof ApiError) || cause.code !== 'TRIP_NOT_FOUND') throw cause;
      this.trips.forget(tripId);
      return null;
    }
  }

  private async seen(tripId: TripId): Promise<{ version: number; value: Trip }> {
    const known = this.trips.get(tripId)?.value ?? (await this.load(tripId));
    if (!known)
      throw new ApiError('TRIP_NOT_FOUND', 404, { title: TRIP_ERRORS.notFound().message });
    return { version: known.meta.version, value: known };
  }

  private edit(tripId: TripId, send: Send): Outcome<Trip> {
    return this.api.command(tripId, ERRORS, async () => {
      const { version } = await this.seen(tripId);
      return ok(this.note(await send({ version, path: { tripId } })));
    });
  }

  private putStatus(
    path: { tripId: TripId; memberId: MemberId },
    version: number,
    status: 'confirmed' | 'pending',
  ) {
    return this.api.change('put', '/trips/{tripId}/members/{memberId}/status', {
      path,
      version,
      body: { status },
    });
  }

  private async readPersonal(tripId: TripId, memberId: MemberId) {
    const { version, data } = await this.api.read(
      '/trips/{tripId}/members/{memberId}/personal-data',
      { path: { tripId, memberId } },
    );
    return { version, data: toPersonalData(data) };
  }

  /**
   * Si la ficha leyó los datos, lo que llega los sustituye. Si no, un campo vacío es «no lo sé»: se
   * conserva lo que haya en la cuenta y solo se añade lo escrito.
   */
  private async savePersonal(
    path: { tripId: TripId; memberId: MemberId },
    typed: PersonalData,
  ): Promise<void> {
    const seen = this.personal.get(path.memberId);
    if (!seen && Object.keys(typed).length === 0) return;
    const stored = seen
      ? { version: seen.version, data: seen.value }
      : await this.readPersonal(path.tripId, path.memberId);
    const next = seen ? typed : { ...stored.data, ...typed };
    if (same(fromPersonalData(next), fromPersonalData(cleanPersonalData(stored.data)))) return;
    const saved = await this.api.change('put', '/trips/{tripId}/members/{memberId}/personal-data', {
      path,
      version: stored.version,
      body: fromPersonalData(next),
    });
    if (seen) this.personal.note(path.memberId, saved.version, toPersonalData(saved.data));
  }
}

/** Qué campos son obligatorios lo comprueba el servidor: aquí puede que no se hayan leído. */
const NO_REQUIRED_FIELDS = DEFAULT_MEMBER_FIELDS_CONFIG;
