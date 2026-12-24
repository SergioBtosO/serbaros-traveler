import type { TripRole } from '../domain/trip-permissions';

/** Acceso de quien ha entrado a un viaje de la cuenta. */
export interface TripAccess {
  readonly role: TripRole;
  /** Su ficha de integrante, si un `owner` la vinculó. */
  readonly memberId: string | null;
}

/**
 * Con qué rol entra la persona en cada viaje de la cuenta (TV2-021). Va aparte del viaje porque puede
 * cambiar sin que suba su versión. Solo en memoria: se aprende de cada respuesta de la API.
 */
export class TripAccesses {
  private readonly known = new Map<string, TripAccess>();
  private readonly listeners = new Set<() => void>();

  of(tripId: string): TripAccess | null {
    return this.known.get(tripId) ?? null;
  }

  /** La lista de viajes trae el rol pero no la ficha: sin `memberId` se conserva la que se sabía. */
  note(tripId: string, role: TripRole, memberId?: string | null): void {
    const before = this.known.get(tripId);
    const next = { role, memberId: memberId === undefined ? (before?.memberId ?? null) : memberId };
    if (before && before.role === next.role && before.memberId === next.memberId) return;
    this.known.set(tripId, next);
    for (const listener of this.listeners) listener();
  }

  onChange(listener: () => void): void {
    this.listeners.add(listener);
  }
}
