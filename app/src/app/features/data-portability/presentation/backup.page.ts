import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ZardButtonComponent } from '@/shared/components/button';
import { ZardCardImports } from '@/shared/components/card';
import { ConfirmDialogComponent } from '@/shared/ui/confirm-dialog.component';
import type { BackupReason } from '../application/backup-store';
import { BACKUPS_KEPT_PER_REASON, nextToPrune } from '../domain/backup-retention';
import type { ImportWarningCode } from '../domain/import-plan';
import { LegacyExportDialogComponent } from './legacy-export-dialog.component';
import { FORMAT_TEXT, WARNING_TEXT } from './portability-messages';
import { PortabilityStore } from './portability.store';

type StrategyKind = 'copy' | 'replace-matching' | 'replace-all';

const REASON_TEXT: Readonly<Record<BackupReason, string>> = {
  'pre-migration': 'Antes de migrar',
  'pre-import': 'Antes de importar',
  'pre-restore': 'Antes de restaurar',
  manual: 'Manual',
};

/**
 * Respaldo y datos (TV1-024, D-26, D-30): exportar (sin PII ni adjuntos por defecto, D-07/D-27),
 * importar con vista previa y estrategia (ADR-014), restaurar los respaldos locales, exportar los
 * datos de la versión anterior mientras existan y borrar todos los datos. Toda acción que reemplaza
 * o borra datos pide confirmación (D-21).
 */
@Component({
  selector: 'tr-backup-page',
  imports: [
    DatePipe,
    DecimalPipe,
    ZardButtonComponent,
    ConfirmDialogComponent,
    LegacyExportDialogComponent,
    ...ZardCardImports,
  ],
  providers: [PortabilityStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './backup.page.html',
})
export class BackupPage {
  protected readonly store = inject(PortabilityStore);
  protected readonly includePersonalData = signal(false);
  protected readonly includeAttachments = signal(false);
  protected readonly strategy = signal<StrategyKind>('copy');
  protected readonly confirmReplace = signal(false);
  protected readonly confirmRestore = signal(false);
  protected readonly confirmErase = signal(false);
  protected readonly confirmEraseLegacy = signal(false);
  private readonly restoreId = signal<string | null>(null);
  protected readonly formatText = FORMAT_TEXT;
  protected readonly warningText = WARNING_TEXT;
  protected readonly reasonText = REASON_TEXT;
  protected readonly keptPerReason = BACKUPS_KEPT_PER_REASON;
  protected readonly warnings = computed<ImportWarningCode[]>(() => [
    ...new Set((this.store.plan()?.warnings ?? []).map((w) => w.code)),
  ]);
  /**
   * M1: avisos de lo que se ajustó al importar (incluidos los de `conform`: importes redondeados,
   * ciudades de unión no encontradas, paradas sin coordenadas, valores por defecto…), sin repetir.
   */
  protected readonly importWarnings = computed<ImportWarningCode[]>(() => [
    ...new Set((this.store.lastImport()?.warnings ?? []).map((w) => w.code)),
  ]);
  /** MA-2 (S06): lo que se ajustó al restaurar (p. ej. una portada sin su blob), sin repetir. */
  protected readonly restoreWarnings = computed<ImportWarningCode[]>(() => [
    ...new Set((this.store.lastRestore()?.warnings ?? []).map((w) => w.code)),
  ]);
  /** m8: el respaldo de cada tipo que se borrará al crear el siguiente de ese tipo. */
  protected readonly pruneNext = computed(() => {
    const backups = this.store.backups();
    const reasons = new Set(backups.map((b) => b.reason));
    return new Set(
      [...reasons].map((r) => nextToPrune(backups, r)).filter((id): id is string => id !== null),
    );
  });

  constructor() {
    void this.store.load();
  }

  protected exportBackup(): Promise<void> {
    return this.store.export({
      includePersonalData: this.includePersonalData(),
      includeAttachments: this.includeAttachments(),
    });
  }

  protected exportFullBackup(): Promise<void> {
    return this.store.export({ includePersonalData: true, includeAttachments: true });
  }

  protected async pick(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    this.strategy.set('copy');
    await this.store.preview({ sizeBytes: file.size, text: () => file.text() });
    input.value = '';
  }

  protected importNow(): void {
    if (this.strategy() === 'copy') void this.store.apply({ kind: 'copy' });
    else this.confirmReplace.set(true);
  }

  protected applyReplace(): void {
    const plan = this.store.plan();
    if (!plan) return;
    if (this.strategy() === 'replace-all') {
      void this.store.apply({ kind: 'replace-all', confirmed: true });
    } else {
      const sourceIds = plan.candidates.filter((c) => c.conflict).map((c) => c.sourceId);
      void this.store.apply({ kind: 'replace-matching', sourceIds });
    }
  }

  protected askRestore(id: string): void {
    this.restoreId.set(id);
    this.confirmRestore.set(true);
  }

  protected restore(): void {
    const id = this.restoreId();
    if (id) void this.store.restore(id);
  }

  /** Tras borrar todo no queda perfil: se recarga la app para volver a la portada. */
  protected async erase(): Promise<void> {
    if (await this.store.erase()) globalThis.location.assign('/bienvenida');
  }
}
