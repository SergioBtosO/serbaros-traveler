import type { IdGenerator } from '@/shared/kernel/application/id-generator';
import type { DomainError } from '@/shared/kernel/domain/domain-error';
import type { MemberId, TripId } from '@/shared/kernel/domain/ids';
import { ok, type Result } from '@/shared/kernel/domain/result';
import type { AttendanceStatus, MemberFieldsConfig } from '../domain/member';
import {
  addMember,
  configureMemberFields,
  deactivateMember,
  removeMember,
  setMemberStatus,
  updateMember,
  type MemberInput,
  type Trip,
} from '../domain/trip';
import { TRIP_ACTIVITY } from './activity-notes';
import type { MemberReferences } from './member-references';
import type { TripEditor } from './trip-editor';

/**
 * Comandos de integrantes (TV1-029, P11, legacy `#panel-members` y M03). Los datos personales son PII
 * de terceros (ADR-007): se guardan solo en el dispositivo y el respaldo los excluye por defecto (D-07).
 */

export interface MemberCommandResult {
  readonly trip: Trip;
  readonly memberId: MemberId;
}

/** Comando AddMember (RN-11, RN-13, RN-14, RN-03): con color de la paleta según la posición. */
export class AddMember {
  constructor(
    private readonly editor: TripEditor,
    private readonly ids: IdGenerator,
  ) {}

  async execute(input: {
    readonly tripId: TripId;
    readonly member: MemberInput;
  }): Promise<Result<MemberCommandResult, DomainError>> {
    const memberId = this.ids.next() as MemberId;
    const result = await this.editor.edit(
      input.tripId,
      (trip) => addMember(trip, { ...input.member, id: memberId }),
      () => TRIP_ACTIVITY.memberAdded(memberId),
    );
    return result.ok ? ok({ trip: result.value, memberId }) : result;
  }
}

/** Comando UpdateMember (RN-11): nombre, rol y datos personales según los campos solicitados. */
export class UpdateMember {
  constructor(private readonly editor: TripEditor) {}

  execute(input: {
    readonly tripId: TripId;
    readonly memberId: MemberId;
    readonly member: MemberInput;
  }): Promise<Result<Trip, DomainError>> {
    return this.editor.edit(
      input.tripId,
      (trip) => updateMember(trip, input.memberId, input.member),
      () => TRIP_ACTIVITY.memberUpdated(input.memberId),
    );
  }
}

/**
 * Comando SetMemberStatus (RN-13): confirmado o pendiente. Sobre un integrante de baja, lo reactiva
 * (D-32) con su historial, sus grupos y su saldo, y vuelve a aplicar RN-03.
 */
export class SetMemberStatus {
  constructor(private readonly editor: TripEditor) {}

  execute(input: {
    readonly tripId: TripId;
    readonly memberId: MemberId;
    readonly status: AttendanceStatus;
  }): Promise<Result<Trip, DomainError>> {
    return this.editor.edit(
      input.tripId,
      (trip) => setMemberStatus(trip, input.memberId, input.status),
      () => TRIP_ACTIVITY.memberStatus(input.memberId, input.status),
    );
  }
}

/** Comando DeactivateMember (D-16): baja que conserva historial, grupos y saldo. */
export class DeactivateMember {
  constructor(private readonly editor: TripEditor) {}

  execute(input: {
    readonly tripId: TripId;
    readonly memberId: MemberId;
  }): Promise<Result<Trip, DomainError>> {
    return this.editor.edit(
      input.tripId,
      (trip) => deactivateMember(trip, input.memberId),
      () => TRIP_ACTIVITY.memberDeactivated(input.memberId),
    );
  }
}

/**
 * Comando RemoveMember (D-16): borrado físico solo si no tiene referencias en otros agregados; si las
 * tiene, `MEMBER_HAS_REFERENCES` y la pantalla ofrece la baja. Limpia sus grupos (RN-19).
 */
export class RemoveMember {
  constructor(
    private readonly editor: TripEditor,
    private readonly references: MemberReferences,
  ) {}

  execute(input: {
    readonly tripId: TripId;
    readonly memberId: MemberId;
  }): Promise<Result<Trip, DomainError>> {
    return this.editor.edit(
      input.tripId,
      async (trip) =>
        removeMember(trip, input.memberId, {
          hasExternalReferences: await this.references.hasReferences(input.tripId, input.memberId),
        }),
      () => TRIP_ACTIVITY.memberRemoved(),
    );
  }
}

/** Comando ConfigureMemberFields (RN-11): obligatorio u opcional por campo; no es retroactivo. */
export class ConfigureMemberFields {
  constructor(private readonly editor: TripEditor) {}

  execute(input: {
    readonly tripId: TripId;
    readonly config: MemberFieldsConfig;
  }): Promise<Result<Trip, DomainError>> {
    return this.editor.edit(
      input.tripId,
      (trip) => ok(configureMemberFields(trip, input.config)),
      () => TRIP_ACTIVITY.fieldsConfigured(),
    );
  }
}
