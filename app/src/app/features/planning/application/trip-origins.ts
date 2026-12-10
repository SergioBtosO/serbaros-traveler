import type { DomainError } from '@/shared/kernel/domain/domain-error';
import type { GeoPoint } from '@/shared/kernel/domain/geo-point';
import type { MemberId, OriginId, StopId, TripId } from '@/shared/kernel/domain/ids';
import type { Result } from '@/shared/kernel/domain/result';
import type { TransportMode } from '@/shared/kernel/domain/transport-mode';

/** Dónde vive un integrante, visto desde el Planificador: un origen, el destino o ninguno. */
export type ResidenceView = OriginId | 'destination' | null;

/** Preferencias de un origen que heredan sus integrantes (legacy M08). */
export interface OriginPreferencesView {
  readonly joinStopId: StopId | null;
  readonly leaveStopId: StopId | null;
  readonly arrivalMode: TransportMode | null;
  readonly departureMode: TransportMode | null;
}

export interface OriginView {
  readonly id: OriginId;
  readonly name: string;
  readonly countryName: string;
  readonly point: GeoPoint | null;
  readonly preferences: OriginPreferencesView;
}

/** Integrante, solo con lo que el Planificador necesita (sin PII). */
export interface ResidentView {
  readonly id: MemberId;
  readonly name: string;
  readonly color: string;
  readonly livesIn: ResidenceView;
  readonly joinStopId?: StopId | null;
  readonly leaveStopId?: StopId | null;
  readonly arrivalMode?: TransportMode | null;
  readonly departureMode?: TransportMode | null;
  readonly returnTo?: string;
}

/** Orígenes del viaje y dónde vive cada integrante. */
export interface TripOriginsSnapshot {
  readonly origins: readonly OriginView[];
  readonly members: readonly ResidentView[];
}

/** Ciudad que se añade como origen (de la búsqueda o de una parada). */
export interface OriginPlace {
  readonly name: string;
  readonly countryName: string;
  readonly point: GeoPoint | null;
}

/**
 * Puerto de salida (TV1-029): los orígenes del viaje viven en Trip Management (RN-15, RN-16) y el
 * Planificador los muestra y los edita. Lo implementa un ACL sobre `trips/public-api.ts` (DR-07). Cada
 * escritura devuelve el estado nuevo.
 */
export abstract class TripOrigins {
  abstract snapshot(tripId: TripId): Promise<TripOriginsSnapshot | null>;
  /** `ORIGIN_DUPLICATED` si ya hay un origen con ese nombre (RN-15). */
  abstract add(
    tripId: TripId,
    place: OriginPlace,
  ): Promise<Result<TripOriginsSnapshot, DomainError>>;
  /**
   * Guarda la ventana M08: las preferencias del origen (no aplica al destino) y quién vive ahí.
   */
  abstract update(
    tripId: TripId,
    residence: OriginId | 'destination',
    preferences: OriginPreferencesView | null,
    residents: readonly MemberId[],
  ): Promise<Result<TripOriginsSnapshot, DomainError>>;
  /** Sus integrantes quedan sin origen (RN-16). */
  abstract remove(
    tripId: TripId,
    originId: OriginId,
  ): Promise<Result<TripOriginsSnapshot, DomainError>>;
}
