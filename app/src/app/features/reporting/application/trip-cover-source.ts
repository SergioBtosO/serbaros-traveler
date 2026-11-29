/**
 * Puerto de salida de reporting: el binario de la portada de un viaje (RN-07), o `null` si no tiene o
 * no se puede leer. Adaptador: TripsCoverSource, ACL sobre la public-api de trips.
 */
export abstract class TripCoverSource {
  abstract cover(tripId: string): Promise<Blob | null>;
}
