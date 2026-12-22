import type { ExistingTripSummary } from '../domain/import-plan';
import type { BackupStore, BackupSummary } from './backup-store';
import type { TripDataGateway } from './trip-data-gateway';

/** `ListLocalBackupsQuery`: snapshots locales, el más reciente primero, sin su contenido. */
export class ListLocalBackupsQuery {
  constructor(private readonly backups: BackupStore) {}

  execute(): Promise<readonly BackupSummary[]> {
    return this.backups.list();
  }
}

/** `ListExportableTripsQuery`: lista resumida de viajes guardados para elegir qué exportar. */
export class ListExportableTripsQuery {
  constructor(private readonly gateway: TripDataGateway) {}

  execute(): Promise<readonly ExistingTripSummary[]> {
    return this.gateway.list();
  }
}
