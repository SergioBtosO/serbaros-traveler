import { inject, Injectable, signal } from '@angular/core';
import {
  ApplyImport,
  type ApplyImportOptions,
  type ImportSummary,
} from '../application/apply-import.use-case';
import type { BackupSummary } from '../application/backup-store';
import {
  ExportBackup,
  type ExportBackupRequest,
  type ExportSummary,
} from '../application/export-backup.use-case';
import {
  EraseAllData,
  EraseLegacyStorage,
  ExportLegacyData,
  GetLegacyDataStatusQuery,
  type LegacyExportSummary,
} from '../application/legacy-data.use-cases';
import {
  ListExportableTripsQuery,
  ListLocalBackupsQuery,
} from '../application/portability.queries';
import { PreviewImport } from '../application/preview-import.use-case';
import { RestoreBackup, type RestoreSummary } from '../application/restore-backup.use-case';
import { MAX_IMPORT_BYTES } from '../domain/import-limits';
import type { ExistingTripSummary, ImportPlan, ImportStrategy } from '../domain/import-plan';
import { portabilityErrorMessage, QUOTA_WITHOUT_ATTACHMENTS } from './portability-messages';

/** Estado de UI de la página de respaldo. Solo invoca casos de uso (hexagonal §1, presentation). */
@Injectable()
export class PortabilityStore {
  private readonly previewImport = inject(PreviewImport);
  private readonly applyImport = inject(ApplyImport);
  private readonly exportBackup = inject(ExportBackup);
  private readonly restoreBackup = inject(RestoreBackup);
  private readonly listBackups = inject(ListLocalBackupsQuery);
  private readonly listTrips = inject(ListExportableTripsQuery);
  private readonly legacyStatus = inject(GetLegacyDataStatusQuery);
  private readonly exportLegacy = inject(ExportLegacyData);
  private readonly eraseLegacy = inject(EraseLegacyStorage);
  private readonly eraseAll = inject(EraseAllData);

  readonly busy = signal(false);
  readonly error = signal<string | null>(null);
  readonly plan = signal<ImportPlan | null>(null);
  /**
   * m8: la importación con adjuntos falló por cuota. Guarda la estrategia elegida para repetirla sin
   * portadas, fotos ni recibos con «Importar sin adjuntos».
   */
  readonly quotaRetry = signal<ImportStrategy | null>(null);
  readonly lastImport = signal<ImportSummary | null>(null);
  readonly lastExport = signal<ExportSummary | null>(null);
  readonly lastRestore = signal<RestoreSummary | null>(null);
  readonly lastLegacyExport = signal<LegacyExportSummary | null>(null);
  readonly hasLegacyData = signal(false);
  readonly hasErasableLegacyData = signal(false);
  readonly legacyExported = signal(false);
  readonly legacyErased = signal(false);
  readonly erased = signal(false);
  readonly backups = signal<readonly BackupSummary[]>([]);
  readonly trips = signal<readonly ExistingTripSummary[]>([]);

  async load(): Promise<void> {
    await this.run(async () => {
      this.backups.set(await this.listBackups.execute());
      this.trips.set(await this.listTrips.execute());
      const legacy = await this.legacyStatus.execute();
      this.hasLegacyData.set(legacy.hasLegacyData);
      this.hasErasableLegacyData.set(legacy.hasErasableData);
      this.legacyExported.set(legacy.hasExportedDump);
    });
  }

  async export(request: ExportBackupRequest): Promise<void> {
    await this.run(async () => {
      const result = await this.exportBackup.execute(request);
      if (result.ok) this.lastExport.set(result.value);
      else this.error.set(portabilityErrorMessage(result.error));
    });
  }

  /** D-30: copia completa de las claves legacy, tras aceptar el aviso de datos personales. */
  async exportLegacyData(): Promise<void> {
    await this.run(async () => {
      const result = await this.exportLegacy.execute({ personalDataAcknowledged: true });
      if (result.ok) {
        this.lastLegacyExport.set(result.value);
        this.legacyExported.set(true);
      } else {
        this.error.set(portabilityErrorMessage(result.error));
      }
    });
  }

  /** D-37: borra v4/v3/v2 tras descargar el volcado y confirmar (tema y perfil intactos). */
  async eraseLegacyData(): Promise<void> {
    await this.run(async () => {
      const result = await this.eraseLegacy.execute({ confirmed: true });
      if (result.ok) {
        this.legacyErased.set(true);
        const legacy = await this.legacyStatus.execute();
        this.hasLegacyData.set(legacy.hasLegacyData);
        this.hasErasableLegacyData.set(legacy.hasErasableData);
      } else {
        this.error.set(portabilityErrorMessage(result.error));
      }
    });
  }

  async preview(file: { readonly sizeBytes: number; readonly text: () => Promise<string> }) {
    await this.run(async () => {
      this.plan.set(null);
      this.lastImport.set(null);
      // El tamaño se comprueba antes de leer el contenido (D-27).
      const text = file.sizeBytes > MAX_IMPORT_BYTES ? '' : await file.text();
      const result = await this.previewImport.execute({ sizeBytes: file.sizeBytes, text });
      if (result.ok) this.plan.set(result.value);
      else this.error.set(portabilityErrorMessage(result.error));
    });
  }

  async apply(strategy: ImportStrategy, options: ApplyImportOptions = {}): Promise<void> {
    const plan = this.plan();
    if (!plan) return;
    this.quotaRetry.set(null);
    await this.run(async () => {
      const result = await this.applyImport.execute(plan, strategy, options);
      if (!result.ok) {
        const canOmit = options.attachments !== 'omit' && plan.totals.attachments > 0;
        const quota = result.error.code === 'IMPORT_QUOTA_EXCEEDED';
        this.error.set(
          quota && !canOmit ? QUOTA_WITHOUT_ATTACHMENTS : portabilityErrorMessage(result.error),
        );
        if (quota && canOmit) this.quotaRetry.set(strategy);
        return;
      }
      this.lastImport.set(result.value);
      this.plan.set(null);
      this.backups.set(await this.listBackups.execute());
      this.trips.set(await this.listTrips.execute());
    });
  }

  /** m8: repite la importación que falló por cuota, sin adjuntos. */
  async retryWithoutAttachments(): Promise<void> {
    const strategy = this.quotaRetry();
    if (strategy) await this.apply(strategy, { attachments: 'omit' });
  }

  cancelImport(): void {
    this.plan.set(null);
    this.quotaRetry.set(null);
  }

  async restore(backupId: string): Promise<void> {
    await this.run(async () => {
      const result = await this.restoreBackup.execute(backupId, { confirmed: true });
      if (result.ok) this.lastRestore.set(result.value);
      else this.error.set(portabilityErrorMessage(result.error));
      this.backups.set(await this.listBackups.execute());
      this.trips.set(await this.listTrips.execute());
    });
  }

  /** D-26: borra todo lo de IndexedDB (tras confirmar); las claves legacy se quedan. */
  async erase(): Promise<boolean> {
    let done = false;
    await this.run(async () => {
      const result = await this.eraseAll.execute({ confirmed: true });
      if (result.ok) {
        done = true;
        this.erased.set(true);
      } else this.error.set(portabilityErrorMessage(result.error));
    });
    return done;
  }

  private async run(work: () => Promise<void>): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    try {
      await work();
    } catch {
      this.error.set('Algo ha fallado. No se ha cambiado nada.');
    } finally {
      this.busy.set(false);
    }
  }
}
