import { inject, Injectable, signal } from '@angular/core';
import { AccountTrips } from '@/shared/kernel/application/account-trips';
import { TripAccesses } from '@/shared/kernel/application/trip-accesses';
import {
  permissionScope,
  type TripCapability,
  type TripRole,
} from '@/shared/kernel/domain/trip-permissions';

/**
 * Qué puede hacer la persona en cada viaje (TV2-021; 08). En un viaje del dispositivo, todo. En uno de la
 * cuenta, lo que diga su rol; mientras no se sepa, solo leer. Quien decide de verdad es la API.
 */
@Injectable({ providedIn: 'root' })
export class TripPermissions {
  private readonly accounts = inject(AccountTrips, { optional: true });
  private readonly accesses = inject(TripAccesses, { optional: true });
  private readonly changes = signal(0);
  private readonly current = signal<string | null>(null);

  constructor() {
    this.accesses?.onChange(() => this.changes.update((n) => n + 1));
  }

  /** El viaje abierto (`TripWorkspaceComponent`): las pantallas de dentro preguntan con `can`. */
  enter(tripId: string | null): void {
    this.current.set(tripId);
  }

  /** En el viaje abierto. `own`: si lo que se va a tocar lo registró esta persona. */
  can(capability: TripCapability, own = true): boolean {
    const tripId = this.current();
    return tripId === null || this.canIn(tripId, capability, own);
  }

  canIn(tripId: string, capability: TripCapability, own = true): boolean {
    const role = this.roleIn(tripId);
    if (role === null) return true;
    const scope = permissionScope(role, capability);
    return scope === 'all' || (scope === 'own' && own);
  }

  /** `null` en un viaje del dispositivo, que no tiene roles. */
  roleIn(tripId: string): TripRole | null {
    this.changes();
    if (!this.accounts?.has(tripId)) return null;
    return this.accesses?.of(tripId)?.role ?? 'viewer';
  }

  /** Rol en el viaje abierto; `null` si es del dispositivo. */
  role(): TripRole | null {
    const tripId = this.current();
    return tripId === null ? null : this.roleIn(tripId);
  }

  /** Ficha de la persona en el viaje abierto. */
  myMemberId(): string | null {
    this.changes();
    const tripId = this.current();
    return (tripId && this.accesses?.of(tripId)?.memberId) || null;
  }
}
