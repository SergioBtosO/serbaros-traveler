import { inject, Injectable, signal } from '@angular/core';
import { AccountTrips } from '@/shared/kernel/application/account-trips';
import { UploadedTrips } from '@/shared/kernel/application/uploaded-trips';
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
/** El original de un viaje subido se conserva como estaba (TV2-023, `D-94`). */
const UPLOADED: ReadonlySet<TripCapability> = new Set([
  'trip.read',
  'trip.export',
  'trip.duplicate',
  'trip.delete',
]);

/**
 * Qué puede hacer la persona en cada viaje (TV2-021; 08). En un viaje del dispositivo, todo. En uno de la
 * cuenta, lo que diga su rol; mientras no se sepa, solo leer. Quien decide de verdad es la API.
 */
@Injectable({ providedIn: 'root' })
export class TripPermissions {
  private readonly accounts = inject(AccountTrips, { optional: true });
  private readonly accesses = inject(TripAccesses, { optional: true });
  private readonly uploads = inject(UploadedTrips, { optional: true });
  private readonly changes = signal(0);
  private readonly current = signal<string | null>(null);

  constructor() {
    const changed = () => this.changes.update((n) => n + 1);
    this.accesses?.onChange(changed);
    this.accounts?.onChange(changed);
    this.uploads?.onChange(changed);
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
    if (role === null) return !this.uploadedIn(tripId) || UPLOADED.has(capability);
    if (this.accounts?.copying() && !FROM_COPY.has(capability)) return false;
    const scope = permissionScope(role, capability);
    return scope === 'all' || (scope === 'own' && own);
  }

  /** Es el original de un viaje que ya se subió: solo se lee. */
  uploadedIn(tripId: string): boolean {
    this.changes();
    return !this.accounts?.has(tripId) && (this.uploads?.isReadOnly(tripId) ?? false);
  }

  /** Está en la cuenta y su original sigue en este dispositivo. */
  hasOriginalHere(tripId: string): boolean {
    this.changes();
    return !!this.accounts?.has(tripId) && (this.uploads?.isReadOnly(tripId) ?? false);
  }

  /** El viaje abierto es un original ya subido. */
  uploaded(): boolean {
    const tripId = this.current();
    return tripId !== null && this.uploadedIn(tripId);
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
