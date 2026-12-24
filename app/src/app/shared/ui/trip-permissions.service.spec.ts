import { TestBed } from '@angular/core/testing';
import { AccountTrips, NoAccountTrips } from '@/shared/kernel/application/account-trips';
import { TripAccesses } from '@/shared/kernel/application/trip-accesses';
import { UploadedTrips } from '@/shared/kernel/application/uploaded-trips';
import { MemoryUploadedTrips } from '@/shared/kernel/testing/memory-uploaded-trips';
import { TripPermissions } from './trip-permissions.service';

class Account extends NoAccountTrips {
  copy = false;
  override copying = () => this.copy;
  override has(tripId = ''): boolean {
    return tripId === 'cuenta';
  }
}

function setup(uploaded: readonly string[] = []) {
  const accesses = new TripAccesses();
  const account = new Account();
  TestBed.configureTestingModule({
    providers: [
      { provide: AccountTrips, useValue: account },
      { provide: TripAccesses, useValue: accesses },
      { provide: UploadedTrips, useValue: new MemoryUploadedTrips(uploaded) },
    ],
  });
  return { account, accesses, permissions: TestBed.inject(TripPermissions) };
}

describe('TripPermissions', () => {
  it('en un viaje del dispositivo se puede todo y no hay rol', () => {
    const { permissions } = setup();
    permissions.enter('local');
    expect(permissions.can('trip.delete')).toBe(true);
    expect(permissions.role()).toBeNull();
    expect(permissions.myMemberId()).toBeNull();
  });

  it('en uno de la cuenta, mientras no se sabe el rol, solo se lee', () => {
    const { permissions } = setup();
    permissions.enter('cuenta');
    expect(permissions.can('trip.read')).toBe(true);
    expect(permissions.can('plan.edit')).toBe(false);
  });

  it('un cambio de rol se nota al momento y la lista de viajes no borra la ficha', () => {
    const { permissions, accesses } = setup();
    permissions.enter('cuenta');
    accesses.note('cuenta', 'editor', 'ana');
    expect(permissions.can('plan.edit')).toBe(true);
    expect(permissions.can('bookings.gate')).toBe(false);
    accesses.note('cuenta', 'owner');
    expect(permissions.can('bookings.gate')).toBe(true);
    expect(permissions.myMemberId()).toBe('ana');
    accesses.note('cuenta', 'owner', null);
    expect(permissions.myMemberId()).toBeNull();
  });

  it('leyendo de la copia nadie cambia nada, salvo en los viajes del dispositivo (TV2-022)', () => {
    const { permissions, accesses, account } = setup();
    accesses.note('cuenta', 'owner', 'ana');
    account.copy = true;
    for (const capability of ['plan.edit', 'personal-data.own', 'membership.leave'] as const) {
      expect(permissions.canIn('cuenta', capability)).toBe(false);
      expect(permissions.canIn('local', capability)).toBe(true);
    }
    expect(permissions.canIn('cuenta', 'trip.export')).toBe(true);
    permissions.enter('local');
    expect(permissions.fromCopy()).toBe(false);
    permissions.enter('cuenta');
    expect(permissions.fromCopy()).toBe(true);
  });

  it('un editor solo borra los pagos que registró', () => {
    const { permissions, accesses } = setup();
    accesses.note('cuenta', 'editor');
    expect(permissions.canIn('cuenta', 'money.delete', true)).toBe(true);
    expect(permissions.canIn('cuenta', 'money.delete', false)).toBe(false);
  });

  it('el original de un viaje subido se lee, se exporta, se duplica y se borra (D-94)', () => {
    const { permissions } = setup(['original', 'cuenta']);
    permissions.enter('original');
    expect(permissions.uploaded()).toBe(true);
    expect(permissions.role()).toBeNull();
    for (const c of ['trip.read', 'trip.export', 'trip.duplicate', 'trip.delete'] as const) {
      expect(permissions.can(c)).toBe(true);
    }
    for (const c of ['trip.define', 'plan.edit', 'money.record', 'plan.my-view'] as const) {
      expect(permissions.can(c)).toBe(false);
    }
    // Con sesión, el mismo id es el viaje de la cuenta.
    expect(permissions.uploadedIn('cuenta')).toBe(false);
  });
});
