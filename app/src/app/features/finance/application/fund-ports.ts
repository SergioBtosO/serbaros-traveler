import type { GroupId, MemberId, TripId } from '@/shared/kernel/domain/ids';
import type { CommonFund } from '../domain/common-fund';

/**
 * Puerto de salida del agregado CommonFund (tabla `commonFunds`, clave `tripId`). Control optimista por
 * `meta.version` (O2): nunca pisa lo guardado por otra pestaña.
 */
export abstract class CommonFundRepository {
  abstract get(tripId: TripId): Promise<CommonFund | null>;
  /** Lanza `ConcurrencyConflictError` si lo guardado no es `meta.version − 1`. */
  abstract save(fund: CommonFund): Promise<void>;
  /** Borrado físico. Idempotente. */
  abstract delete(tripId: TripId): Promise<void>;
}

/** Integrante tal como lo ve el fondo: sin PII (nombre, color y estado; D-16). */
export interface FundTripMember {
  readonly id: MemberId;
  readonly name: string;
  readonly color: string;
  /** `inactive` es la baja (D-16). */
  readonly status: 'confirmed' | 'pending' | 'inactive';
}

/** Grupo personalizado del viaje (`Trip.groups`, RN-19). */
export interface FundTripGroup {
  readonly id: GroupId;
  readonly name: string;
  readonly types: readonly string[];
  readonly memberIds: readonly MemberId[];
}

/** Lo que el fondo lee del viaje: integrantes en orden de alta y grupos. */
export interface FundTripContext {
  readonly members: readonly FundTripMember[];
  readonly groups: readonly FundTripGroup[];
}

/** Puerto de salida: integrantes y grupos del viaje. Adaptador: ACL sobre `GetTripQuery` de trips. */
export abstract class FundTripReader {
  abstract read(tripId: TripId): Promise<FundTripContext | null>;
}
