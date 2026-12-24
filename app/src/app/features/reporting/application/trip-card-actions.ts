/** Resultado de una acción de la tarjeta: el título afectado o un código de error estable. */
export type TripActionOutcome =
  | { readonly ok: true; readonly title: string }
  | { readonly ok: false; readonly code: string; readonly message?: string };

/**
 * Puerto ACL de reporting hacia los comandos de trips (DR-07), para las acciones de la tarjeta de Mis
 * viajes. Reporting no decide nada: delega en DuplicateTrip y DeleteTrip. Adaptador: TripsCatalog.
 * Mismo patrón que SeenNotificationsStore de notifications sobre profile.
 */
export abstract class TripCatalog {
  abstract duplicate(tripId: string): Promise<TripActionOutcome>;
  abstract remove(tripId: string): Promise<TripActionOutcome>;
}

/** Comando DuplicateTripFromDashboard (botón «Duplicar viaje» de la tarjeta). */
export class DuplicateTripFromDashboard {
  constructor(private readonly catalog: TripCatalog) {}

  execute(tripId: string): Promise<TripActionOutcome> {
    return this.catalog.duplicate(tripId);
  }
}

/** Comando DeleteTripFromDashboard. La confirmación (D-21) la pide la página antes de llamarlo. */
export class DeleteTripFromDashboard {
  constructor(private readonly catalog: TripCatalog) {}

  execute(tripId: string): Promise<TripActionOutcome> {
    return this.catalog.remove(tripId);
  }
}
