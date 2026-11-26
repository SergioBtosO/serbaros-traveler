import { Injector } from '@angular/core';
import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { LinkedMemberRenamer } from '@/features/profile/application/linked-member-renamer';
import { RenameTraveler } from '@/features/profile/application/rename-traveler.use-case';
import { TravelerProfileRepository } from '@/features/profile/application/traveler-profile-repository';
import { TripsLinkedMemberRenamer } from '@/features/profile/infrastructure/acl/trips-linked-member-renamer';
import { DexieTravelerProfileRepository } from '@/features/profile/infrastructure/dexie/dexie-traveler-profile-repository';
import { SAMPLE_PROFILE } from '@/features/profile/testing/traveler-profile-repository.contract';
import { RenameLinkedMembers } from '@/features/trips/public-api';
import { TripRepository } from '@/features/trips/application/trip-repository';
import { addMember } from '@/features/trips/domain/trip';
import { DexieTripRepository } from '@/features/trips/infrastructure/dexie/dexie-trip-repository';
import { sampleTrip } from '@/features/trips/testing/trip-fixtures';
import { DexieTransactionRunner } from '@/shared/infrastructure/db/dexie-transaction-runner';
import { ProfileDbTables } from '@/shared/infrastructure/db/profile-tables';
import { TravelerDb } from '@/shared/infrastructure/db/traveler-db';
import { TripsDbTables } from '@/shared/infrastructure/db/trips-tables';
import { Clock } from '@/shared/kernel/application/clock';
import { TransactionRunner } from '@/shared/kernel/application/transaction-runner';
import type { MemberId, TravelerProfileId } from '@/shared/kernel/domain/ids';
import { FixedClock } from '@/shared/kernel/testing/fixed-clock';

let n = 0;
function setup() {
  const db = new TravelerDb(`rename-linked-test-${++n}`, {
    indexedDB: new IDBFactory(),
    IDBKeyRange,
  });
  const injector = Injector.create({
    providers: [
      { provide: TravelerDb, useValue: db },
      { provide: ProfileDbTables, useExisting: TravelerDb },
      { provide: TripsDbTables, useExisting: TravelerDb },
      { provide: Clock, useValue: new FixedClock('2026-11-27T10:00:00.000Z') },
      { provide: TransactionRunner, useClass: DexieTransactionRunner },
      { provide: TravelerProfileRepository, useClass: DexieTravelerProfileRepository },
      { provide: TripRepository, useClass: DexieTripRepository },
      {
        provide: RenameLinkedMembers,
        useFactory: (r: TripRepository, c: Clock) => new RenameLinkedMembers(r, c),
        deps: [TripRepository, Clock],
      },
      { provide: LinkedMemberRenamer, useClass: TripsLinkedMemberRenamer },
      {
        provide: RenameTraveler,
        useFactory: (p: TravelerProfileRepository, l: LinkedMemberRenamer, tx: TransactionRunner) =>
          new RenameTraveler(p, l, tx),
        deps: [TravelerProfileRepository, LinkedMemberRenamer, TransactionRunner],
      },
    ],
  });
  return {
    db,
    profiles: injector.get(TravelerProfileRepository),
    trips: injector.get(TripRepository),
    renameTraveler: injector.get(RenameTraveler),
  };
}

const withProfile = (trip: ReturnType<typeof sampleTrip>, profileId: TravelerProfileId) => ({
  ...trip,
  members: [{ ...trip.members[0], travelerProfileId: profileId }, ...trip.members.slice(1)],
});

describe('RN-65: RenameTraveler + TripsLinkedMemberRenamer (Dexie + transacción)', () => {
  it('propaga el nuevo nombre a los integrantes enlazados en todos los viajes y sube versión', async () => {
    const { profiles, trips, renameTraveler } = setup();
    await profiles.save(SAMPLE_PROFILE);

    const linkedTrip = withProfile(sampleTrip(1), SAMPLE_PROFILE.id);
    const otherProfile = '00000000-0000-4000-8000-000000000099' as TravelerProfileId;
    const extra = addMember(sampleTrip(2), {
      id: '00000000-0000-4000-8000-000000000199' as MemberId,
      name: 'Otro viajero',
      travelerProfileId: otherProfile,
    });
    if (!extra.ok) throw new Error(extra.error.code);
    const untouchedTrip = {
      ...extra.value,
      members: extra.value.members.filter((m) => m.travelerProfileId === otherProfile),
    };
    await trips.save(linkedTrip);
    await trips.save(untouchedTrip);

    const result = await renameTraveler.execute('  Clara Renovada ');
    expect(result.ok).toBe(true);
    expect((await profiles.get())?.name).toBe('Clara Renovada');

    const savedLinked = await trips.get(linkedTrip.id);
    expect(savedLinked?.members[0].name).toBe('Clara Renovada');
    expect(savedLinked?.meta.version).toBe(2);

    const savedUntouched = await trips.get(untouchedTrip.id);
    expect(savedUntouched?.members[0].name).toBe('Otro viajero');
    expect(savedUntouched?.meta.version).toBe(1);
  });

  it('si falla la propagación en medio de la transacción, hace rollback del perfil', async () => {
    const { db, profiles, trips, renameTraveler } = setup();
    await profiles.save(SAMPLE_PROFILE);
    const linkedTrip = withProfile(sampleTrip(1), SAMPLE_PROFILE.id);
    await trips.save(linkedTrip);

    // Simula un conflicto optimista dentro de la transacción alterando `trips.put` tras leer.
    const origSave = trips.save.bind(trips);
    vi.spyOn(trips, 'save').mockImplementationOnce(async (trip) => {
      await db.trips.update(trip.id, { version: trip.meta.version });
      return origSave(trip);
    });

    const result = await renameTraveler.execute('No Debe Guardarse');
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe('TRIP_CHANGED_ELSEWHERE');
    expect((await profiles.get())?.name).toBe(SAMPLE_PROFILE.name);
    expect((await trips.get(linkedTrip.id))?.members[0].name).toBe(linkedTrip.members[0].name);
  });
});
