import type { GeoPoint } from '@/shared/kernel/domain/geo-point';
import { haversineKm } from '@/shared/kernel/domain/geo-point';
import type { LegacyId, StopId } from '@/shared/kernel/domain/ids';
import type { Money } from '@/shared/kernel/domain/money';
import { normalizeForComparison } from '@/shared/kernel/domain/text';
import type { TransportMode } from '@/shared/kernel/domain/transport-mode';
import type { CountryKey, PaintStyle } from './painted-country';

/** Lugar de una parada (resultado del geocodificador o de las ciudades populares). */
export interface Place {
  readonly name: string;
  /** Clave del país en el atlas si el catálogo la conoce; `null` si no. */
  readonly countryKey: CountryKey | null;
  readonly countryNameEs: string;
  /** El legacy lo guarda a veces en español (Nominatim con `accept-language=es`). */
  readonly countryNameEn: string;
  readonly point: GeoPoint;
}

/**
 * Tarifas personalizadas de la parada (RN-33): hospedaje y comida por persona y noche, y tramo de
 * llegada por persona. Se guardan en la moneda en que se escriben (D-13); el legacy las tenía en EUR.
 */
export interface CustomRates {
  readonly lodging?: Money;
  readonly food?: Money;
  readonly leg?: Money;
}

/**
 * Hospedaje gratuito («🏠 Casa 0 €», casa de un anfitrión): la parada tiene una tarifa de hospedaje
 * personalizada de 0. Como toda tarifa personalizada, se conserva al cambiar de estilo; quitarla
 * vuelve a la tarifa orientativa de la ciudad.
 */
export const isFreeStay = (stop: Pick<Stop, 'customRates'>): boolean =>
  stop.customRates.lodging?.amountMinor === 0;

/** Parada de una ruta (entidad de `TripPlan`). La 1.ª parada es el destino o punto de encuentro. */
export interface Stop {
  readonly id: StopId;
  readonly legacyId?: LegacyId;
  readonly place: Place;
  /** Entero ≥ 0 (RN-28). */
  readonly nights: number;
  /** Medio del tramo que llega a esta parada (RN-27). En la 1.ª parada no se usa. */
  readonly transportFromPrev: TransportMode;
  /** `false` = tramo cortado: no cuenta en km ni en coste de transporte (RN-29). */
  readonly connectedFromPrev: boolean;
  readonly customRates: CustomRates;
  /** Pincel con el que se añadió; con RN-30 pinta su país. */
  readonly paint: PaintStyle;
}

/** Noches de una parada nueva (RN-28, `addCityPin`). */
export const DEFAULT_STOP_NIGHTS = 2;

/** Noches cuando el dato falta en datos legacy (RN-28, `normCities` l. 5632): 0 la 1.ª y 2 el resto. */
export const defaultNightsWhenMissing = (index: number): number =>
  index === 0 ? 0 : DEFAULT_STOP_NIGHTS;

/** Por debajo de esta distancia a la parada anterior, el transporte sugerido es el auto. */
export const CAR_THRESHOLD_KM = 90;
/** Hasta esta distancia a la parada anterior, el transporte sugerido es el tren. */
export const TRAIN_THRESHOLD_KM = 450;

/** Transporte sugerido por distancia: < 90 km auto, 90–450 km tren, > 450 km avión. */
export function suggestTransport(previous: GeoPoint | null, next: GeoPoint): TransportMode {
  if (!previous) return 'plane';
  const km = haversineKm(previous, next);
  if (km < CAR_THRESHOLD_KM) return 'car';
  if (km <= TRAIN_THRESHOLD_KM) return 'train';
  return 'plane';
}

export const isValidNights = (nights: number): boolean =>
  Number.isSafeInteger(nights) && nights >= 0;

/**
 * Número de visita de la parada en su ruta (RN-26, «2.ª vez»): 1 + paradas anteriores con el mismo
 * nombre normalizado y a menos de 0,25° en latitud y longitud (legacy l. 6842–6856).
 */
export function visitNumber(stops: readonly Stop[], index: number): number {
  const stop = stops[index];
  if (!stop) return 0;
  const name = normalizeForComparison(stop.place.name);
  const earlier = stops
    .slice(0, index)
    .filter(
      (s) =>
        normalizeForComparison(s.place.name) === name &&
        Math.abs(s.place.point.lat - stop.place.point.lat) < 0.25 &&
        Math.abs(s.place.point.lon - stop.place.point.lon) < 0.25,
    );
  return earlier.length + 1;
}
