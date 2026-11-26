import type { GeoPoint } from '@/shared/kernel/domain/geo-point';
import type { LegacyId, OriginId, StopId } from '@/shared/kernel/domain/ids';
import type { TransportMode } from '@/shared/kernel/domain/transport-mode';

/** Preferencias del origen que heredan sus integrantes (01 §5, `makeOrigin` l. 13583). */
export interface OriginPreferences {
  readonly joinStopId: StopId | null;
  readonly leaveStopId: StopId | null;
  readonly arrivalMode: TransportMode | null;
  readonly departureMode: TransportMode | null;
}

export const EMPTY_ORIGIN_PREFERENCES: OriginPreferences = {
  joinStopId: null,
  leaveStopId: null,
  arrivalMode: null,
  departureMode: null,
};

/** Ciudad donde viven integrantes. No forma parte de la ruta. Nombre único normalizado (RN-15). */
export interface Origin {
  readonly id: OriginId;
  readonly legacyId?: LegacyId;
  readonly name: string;
  /** País en español (legacy `countryEs`); vacío si se desconoce. */
  readonly countryName: string;
  readonly point: GeoPoint | null;
  readonly preferences: OriginPreferences;
}
