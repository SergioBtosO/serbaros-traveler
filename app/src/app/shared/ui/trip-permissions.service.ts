import { inject, Injectable, signal } from '@angular/core';
import { AccountTrips } from '@/shared/kernel/application/account-trips';
import { TripAccesses } from '@/shared/kernel/application/trip-accesses';
import {
  permissionScope,
  type TripCapability,
  type TripRole,
} from '@/shared/kernel/domain/trip-permissions';

/** Leyendo de la copia no se cambia nada, ni lo que siempre puede cualquier rol (TV2-022). */
const FROM_COPY: ReadonlySet<TripCapability> = new Set([
  'trip.read',
  'trip.export',
  'membership.read',
]);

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
    const changed = () => this.changes.update((n) => n + 1);
    this.accesses?.onChange(changed);
    this.accounts?.onChange(changed);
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
    if (this.accounts?.copying() && !FROM_COPY.has(capability)) return false;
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

  /** El viaje abierto es de la cuenta y se está leyendo de la copia. */
  fromCopy(): boolean {
    return this.role() !== null && (this.accounts?.copying() ?? false);
  }

  /** Ficha de la persona en el viaje abierto. */
  myMemberId(): string | null {
    this.changes();
    const tripId = this.current();
    return (tripId && this.accesses?.of(tripId)?.memberId) || null;
  }
}
