import { computed, inject, Injectable, signal } from '@angular/core';
import { ApplyImport, type ImportSummary } from '../application/apply-import.use-case';
import type { BackupSummary } from '../application/backup-store';
import { ExportBackup, type ExportSummary } from '../application/export-backup.use-case';
import {
  MigrateLegacyStorage,
  type MigrationOutcome,
  type MigrationPreview,
} from '../application/migrate-legacy-storage.use-case';
import { ListLocalBackupsQuery } from '../application/portability.queries';
import { PreviewImport } from '../application/preview-import.use-case';
import { RestoreBackup, type RestoreSummary } from '../application/restore-backup.use-case';
import type { ExportOptions } from '../domain/backup-format';
import { MAX_IMPORT_BYTES } from '../domain/import-limits';
import type { ImportPlan, ImportStrategy } from '../domain/import-plan';
import { portabilityErrorMessage } from './portability-messages';

/** Estado de UI de la página de respaldo. Solo invoca casos de uso (hexagonal §1, presentation). */
@Injectable()
export class PortabilityStore {
  private readonly previewImport = inject(PreviewImport);
  private readonly applyImport = inject(ApplyImport);
  private readonly exportBackup = inject(ExportBackup);
  private readonly restoreBackup = inject(RestoreBackup);
  private readonly migrateLegacy = inject(MigrateLegacyStorage);
  private readonly listBackups = inject(ListLocalBackupsQuery);

  readonly busy = signal(false);
  readonly error = signal<string | null>(null);
  readonly plan = signal<ImportPlan | null>(null);
  readonly lastImport = signal<ImportSummary | null>(null);
  readonly lastExport = signal<ExportSummary | null>(null);
  readonly lastRestore = signal<RestoreSummary | null>(null);
  readonly migration = signal<MigrationPreview | null>(null);
  readonly lastMigration = signal<MigrationOutcome | null>(null);
  readonly backups = signal<readonly BackupSummary[]>([]);
  readonly hasConflicts = computed(() => this.plan()?.hasConflicts ?? false);

  async load(): Promise<void> {
    await this.run(async () => {
      this.backups.set(await this.listBackups.execute());
      const preview = await this.migrateLegacy.preview();
      if (preview.ok) this.migration.set(preview.value);
      else this.error.set(portabilityErrorMessage(preview.error));
    });
  }

  async export(options: ExportOptions): Promise<void> {
    await this.run(async () => {
      const result = await this.exportBackup.execute(options);
      if (result.ok) this.lastExport.set(result.value);
      else this.error.set(portabilityErrorMessage(result.error));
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

  async apply(strategy: ImportStrategy): Promise<void> {
    const plan = this.plan();
    if (!plan) return;
    await this.run(async () => {
      const result = await this.applyImport.execute(plan, strategy);
      if (!result.ok) {
        this.error.set(portabilityErrorMessage(result.error));
        return;
      }
      this.lastImport.set(result.value);
      this.plan.set(null);
      this.backups.set(await this.listBackups.execute());
    });
  }

  cancelImport(): void {
    this.plan.set(null);
  }

  async migrate(options: { readonly useOlderFormats?: boolean } = {}): Promise<void> {
    await this.run(async () => {
      const result = await this.migrateLegacy.execute(options);
      if (!result.ok) {
        this.error.set(portabilityErrorMessage(result.error));
        return;
      }
      if ('record' in result.value && !('status' in result.value)) {
        this.lastMigration.set(result.value);
      }
      const preview = await this.migrateLegacy.preview(options);
      if (preview.ok) this.migration.set(preview.value);
      this.backups.set(await this.listBackups.execute());
    });
  }

  async restore(backupId: string): Promise<void> {
    await this.run(async () => {
      const result = await this.restoreBackup.execute(backupId, { confirmed: true });
      if (result.ok) this.lastRestore.set(result.value);
      else this.error.set(portabilityErrorMessage(result.error));
      this.backups.set(await this.listBackups.execute());
    });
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
