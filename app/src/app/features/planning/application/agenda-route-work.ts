import type { TripId } from '@/shared/kernel/domain/ids';

/**
 * Puerto de salida (D-43, RN-24): ¿hay trabajo ligado a la ruta de agenda? Hay trabajo si la puerta
 * de Reservas está aprobada o si existen partidas o entradas de agenda (legacy `setAgendaRoute`,
 * l. 13446-13465). Adaptador: ACL sobre las public-api de bookings y agenda.
 */
export abstract class AgendaRouteWork {
  abstract hasWork(tripId: TripId): Promise<boolean>;

  isApproved?(tripId: TripId): Promise<boolean>;
}

/**
 * Consulta HasAgendaRouteWorkQuery: la presentación la usa para pedir confirmación antes de
 * SetAgendaRoute o de borrar la ruta de agenda (D-43, D-21). Si no se puede leer, responde `true`
 * (mejor confirmar de más que cambiar sin aviso).
 */
export class HasAgendaRouteWorkQuery {
  constructor(private readonly work: AgendaRouteWork) {}

  async execute(tripId: TripId): Promise<boolean> {
    try {
      return await this.work.hasWork(tripId);
    } catch {
      return true;
    }
  }

  async isApproved(tripId: TripId): Promise<boolean> {
    if (!this.work.isApproved) return false;
    try {
      return await this.work.isApproved(tripId);
    } catch {
      return false;
    }
  }
}
