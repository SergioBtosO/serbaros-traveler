import { Injectable, inject } from '@angular/core';
import { GetTripPlanQuery, ImportTripPlan } from '@/features/planning/public-api';
import { GetProfileQuery, RestoreTravelerProfile } from '@/features/profile/public-api';
import { DeleteTrip, ImportTrip, ListTripsQuery } from '@/features/trips/public-api';
import { DataPortabilityDbTables } from '@/shared/infrastructure/db/data-portability-tables';
import { Clock } from '@/shared/kernel/application/clock';
import { TransactionRunner } from '@/shared/kernel/application/transaction-runner';
import {
  TripDataGateway,
  type ConformedTrips,
  type TripChanges,
} from '../../application/trip-data-gateway';
import type { ExistingTripSummary, ImportWarning } from '../../domain/import-plan';
import type { PendingTripPayload } from '../../domain/pending-trip-payload';
import type { PortableTrip } from '../../domain/portable-trip';
import { fromDomain, toDomain } from '../trips/portable-trip-mapper';
import { fromPayloadRecord, toPayloadRecord } from './dexie-pending-trip-payload-store';

/** Error que deshace la transacción cuando un borrado previo no se puede hacer. */
export class TripReplaceError extends Error {
  override readonly name = 'TripReplaceError';
}

/** ¿Lleva el payload algo que guardar (reservas, agenda, bitácora, portada o traza legacy)? */
const hasContent = (p: PendingTripPayload): boolean =>
  p.booking.items.length > 0 ||
  p.booking.payments.length > 0 ||
  p.booking.fund.contributions.length > 0 ||
  p.booking.subgroups.length > 0 ||
  p.booking.checklist.length > 0 ||
  p.booking.approved ||
  p.booking.routeApproved ||
  p.booking.budgetApproved ||
  p.booking.membersConfirmed ||
  p.booking.fund.closed ||
  p.agenda.entries.length > 0 ||
  Object.keys(p.agenda.meta).length > 0 ||
  p.history.length > 0 ||
  p.coverImage !== '' ||
  p.legacy !== undefined;

/**
 * Adaptador de `TripDataGateway` sobre trips, planning y las tablas de data-portability (B1, opción A).
 *
 * `apply` hace todo dentro de `TransactionRunner.run(...)`: borra con `DeleteTrip` (que también borra
 * el payload pendiente, `TripScopedDataEraser`), guarda con `ImportTrip`/`ImportTripPlan` (que validan
 * y lanzan), escribe `legacyPayloads`, el `MigrationRecord`, las revocaciones y el perfil. Si algo
 * lanza, no queda nada escrito. Dentro solo se espera a repositorios: el mapeo se hace antes.
 */
@Injectable()
export class DexieTripDataGateway extends TripDataGateway {
  private readonly tx = inject(TransactionRunner);
  private readonly tables = inject(DataPortabilityDbTables);
  private readonly clock = inject(Clock);
  private readonly listTrips = inject(ListTripsQuery);
  private readonly importTrip = inject(ImportTrip);
  private readonly deleteTrip = inject(DeleteTrip);
  private readonly importPlan = inject(ImportTripPlan);
  private readonly getPlan = inject(GetTripPlanQuery);
  private readonly getProfile = inject(GetProfileQuery);
  private readonly restoreProfile = inject(RestoreTravelerProfile);

  async list(): Promise<readonly ExistingTripSummary[]> {
    return (await this.listTrips.execute()).map((t) => ({
      id: t.id,
      legacyId: t.legacyId ?? null,
      title: t.definition.title,
    }));
  }

  async exportAll(): Promise<readonly PortableTrip[]> {
    const trips = await this.listTrips.execute();
    const out: PortableTrip[] = [];
    for (const trip of trips) {
      const plan = await this.getPlan.execute(trip.id);
      const record = await this.tables.legacyPayloads.get(trip.id);
      out.push(fromDomain(trip, plan, record ? fromPayloadRecord(record) : null));
    }
    return out;
  }

  async conform(trips: readonly PortableTrip[]): Promise<ConformedTrips> {
    const warnings: ImportWarning[] = [];
    const at = this.clock.now();
    const conformed = trips.map((t) => {
      const d = toDomain(t, at, warnings);
      return fromDomain(d.trip, d.plan, d.pending);
    });
    return { trips: conformed, warnings };
  }

  async apply(changes: TripChanges): Promise<void> {
    const at = this.clock.now();
    const domains = changes.put.map((t) => toDomain(t, at, []));
    const putIds = new Set(domains.map((d) => d.trip.id as string));
    await this.tx.run(async () => {
      const existing = new Set((await this.listTrips.execute()).map((t) => t.id as string));
      // Reemplazar = borrar + importar (control optimista: ImportTrip exige versión 1 y que no exista).
      const toDelete = new Set([
        ...changes.delete.filter((id) => existing.has(id)),
        ...[...putIds].filter((id) => existing.has(id)),
      ]);
      for (const id of toDelete) {
        const deleted = await this.deleteTrip.execute(id as Parameters<DeleteTrip['execute']>[0]);
        if (!deleted.ok) throw new TripReplaceError(deleted.error.code);
      }
      for (const d of domains) {
        await this.importTrip.execute(d.trip);
        await this.importPlan.execute(d.plan);
        if (hasContent(d.pending)) {
          await this.tables.legacyPayloads.put(toPayloadRecord(d.pending, at));
        }
      }
      if (changes.revokeMigrations?.length) {
        await this.tables.migrations.bulkDelete([...changes.revokeMigrations]);
      }
      if (changes.migration) await this.tables.migrations.put({ ...changes.migration });
      if (changes.profile) {
        const current = await this.getProfile.execute();
        if (changes.profile.mode === 'replace' || !current) {
          await this.restoreProfile.execute(changes.profile.profile);
        }
      }
    });
  }
}
