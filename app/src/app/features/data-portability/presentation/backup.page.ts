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
  template: `
    <section
      class="mx-auto flex max-w-3xl flex-col gap-6 p-4 md:p-6"
      aria-labelledby="backup-title"
    >
      <h2 id="backup-title" class="font-display text-2xl font-bold">Respaldo y datos</h2>

      @if (store.error(); as error) {
        <p class="text-destructive text-sm" role="alert">{{ error }}</p>
      }

      <z-card>
        <z-card-header>
          <h3 data-slot="card-title" class="font-heading text-base/snug font-medium">
            Exportar respaldo
          </h3>
        </z-card-header>
        <z-card-content class="flex flex-col gap-3">
          <label class="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              [checked]="includePersonalData()"
              (change)="includePersonalData.set($any($event.target).checked)"
            />
            <span>
              Incluir datos personales de los integrantes y localizadores de reservas
              <span class="text-muted-foreground block">
                Documento, fecha de nacimiento, teléfono, correo… Guarda el archivo en un sitio
                seguro.
              </span>
            </span>
          </label>
          <label class="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              [checked]="includeAttachments()"
              (change)="includeAttachments.set($any($event.target).checked)"
            />
            Incluir portadas, fotos y recibos
          </label>
          <button
            z-button
            type="button"
            class="self-start"
            [disabled]="store.busy()"
            (click)="exportBackup()"
          >
            Descargar respaldo JSON
          </button>
          @if (store.lastExport(); as exported) {
            <p class="text-sm" role="status">
              Respaldo descargado: {{ exported.fileName }}.
              @if (exported.excluded.personalDataFields + exported.excluded.attachments > 0) {
                No incluye datos personales ni adjuntos: no restaura el viaje completo.
              }
            </p>
          }
        </z-card-content>
      </z-card>

      <z-card>
        <z-card-header>
          <h3 data-slot="card-title" class="font-heading text-base/snug font-medium">
            Importar respaldo
          </h3>
        </z-card-header>
        <z-card-content class="flex flex-col gap-3">
          <label for="import-file" class="text-sm font-medium">Archivo JSON (máximo 50 MB)</label>
          <input
            id="import-file"
            type="file"
            accept="application/json,.json"
            [disabled]="store.busy()"
            (change)="pick($event)"
          />

          @if (store.plan(); as plan) {
            <div class="flex flex-col gap-3" data-testid="import-preview">
              <p class="text-sm font-medium">{{ formatText[plan.format] }}</p>
              <ul class="flex flex-col gap-1 text-sm">
                @for (c of plan.candidates; track c.sourceId) {
                  <li>
                    <strong>{{ c.title }}</strong>
                    <span class="text-muted-foreground">
                      · {{ c.counts.stops | number }} paradas ·
                      {{ c.counts.members | number }} integrantes ·
                      {{ c.counts.bookingItems | number }} reservas
                      @if (c.conflict) {
                        · ya existe en este dispositivo
                      } @else if (c.sameTitleAs.length) {
                        · mismo título que un viaje tuyo
                      }
                    </span>
                  </li>
                }
              </ul>
              @if (warnings().length) {
                <ul class="text-muted-foreground list-disc pl-5 text-sm" aria-label="Avisos">
                  @for (w of warnings(); track w) {
                    <li>{{ warningText[w] }}</li>
                  }
                </ul>
              }
              <fieldset class="flex flex-col gap-1 text-sm">
                <legend class="mb-1 font-medium">¿Cómo quieres importarlo?</legend>
                <label class="flex items-center gap-2">
                  <input
                    type="radio"
                    name="strategy"
                    value="copy"
                    [checked]="strategy() === 'copy'"
                    (change)="strategy.set('copy')"
                  />
                  Añadir como copia (no se toca nada de lo que ya tienes)
                </label>
                @if (plan.hasConflicts) {
                  <label class="flex items-center gap-2">
                    <input
                      type="radio"
                      name="strategy"
                      value="replace-matching"
                      [checked]="strategy() === 'replace-matching'"
                      (change)="strategy.set('replace-matching')"
                    />
                    Reemplazar los viajes que ya existen
                  </label>
                }
                @if (plan.existingTrips > 0) {
                  <label class="flex items-center gap-2">
                    <input
                      type="radio"
                      name="strategy"
                      value="replace-all"
                      [checked]="strategy() === 'replace-all'"
                      (change)="strategy.set('replace-all')"
                    />
                    Reemplazar todos mis viajes por los del respaldo
                  </label>
                }
              </fieldset>
              <div class="flex gap-2">
                <button z-button type="button" [disabled]="store.busy()" (click)="importNow()">
                  Importar
                </button>
                <button z-button type="button" zType="outline" (click)="store.cancelImport()">
                  Cancelar
                </button>
              </div>
            </div>
          }
          @if (store.lastImport(); as imported) {
            <p class="text-sm" role="status">
              Importación completada: {{ imported.written.length }}
              {{ imported.written.length === 1 ? 'viaje' : 'viajes' }}.
              @if (imported.backupId) {
                Se guardó un respaldo previo que puedes restaurar abajo.
              }
            </p>
            @if (importWarnings().length) {
              <ul
                class="text-muted-foreground list-disc pl-5 text-sm"
                aria-label="Avisos de la importación"
                data-testid="import-warnings"
              >
                @for (w of importWarnings(); track w) {
                  <li>{{ warningText[w] }}</li>
                }
              </ul>
            }
          }
        </z-card-content>
      </z-card>

      <z-card>
        <z-card-header>
          <h3 data-slot="card-title" class="font-heading text-base/snug font-medium">
            Respaldos en este dispositivo
          </h3>
        </z-card-header>
        <z-card-content class="flex flex-col gap-2">
          <p class="text-muted-foreground text-sm">
            Se guardan los {{ keptPerReason }} más recientes de cada tipo. Al crear uno nuevo del
            mismo tipo se borra el más antiguo, marcado abajo.
          </p>
          @if (store.backups().length === 0) {
            <p class="text-muted-foreground text-sm">Aún no hay respaldos locales.</p>
          } @else {
            <ul class="flex flex-col gap-2" aria-label="Respaldos locales">
              @for (b of store.backups(); track b.id) {
                <li class="flex items-center justify-between gap-2 text-sm">
                  <span>
                    {{ reasonText[b.reason] }} · {{ b.createdAt | date: 'medium' }} ·
                    {{ b.label }}
                    @if (pruneNext().has(b.id)) {
                      <span class="text-muted-foreground">· se borrará con el siguiente</span>
                    }
                  </span>
                  <button
                    z-button
                    type="button"
                    zType="outline"
                    zSize="sm"
                    [disabled]="store.busy()"
                    (click)="askRestore(b.id)"
                  >
                    Restaurar
                  </button>
                </li>
              }
            </ul>
          }
          @if (store.lastRestore(); as restored) {
            <p class="text-sm" role="status">
              Respaldo restaurado: {{ restored.restoredTrips }}
              {{ restored.restoredTrips === 1 ? 'viaje' : 'viajes' }}.
            </p>
          }
        </z-card-content>
      </z-card>

      @if (store.hasLegacyData()) {
        <z-card data-testid="legacy-data-card">
          <z-card-header>
            <h3 data-slot="card-title" class="font-heading text-base/snug font-medium">
              Datos de la versión anterior
            </h3>
          </z-card-header>
          <z-card-content class="flex flex-col gap-3">
            <p class="text-sm">
              Este navegador conserva los datos de la versión anterior de Traveler. No se han
              cargado en esta versión. Puedes descargarlos para enviárselos a Serbaros y que los
              carguen por ti.
            </p>
            <button
              z-button
              type="button"
              zType="outline"
              class="self-start"
              [disabled]="store.busy()"
              (click)="legacyExport.open()"
            >
              Exportar datos de la versión anterior
            </button>
            @if (store.lastLegacyExport(); as done) {
              <p class="text-sm" role="status">Datos descargados: {{ done.fileName }}.</p>
            }
          </z-card-content>
        </z-card>
      }

      <z-card>
        <z-card-header>
          <h3 data-slot="card-title" class="font-heading text-base/snug font-medium">
            Borrar todos los datos
          </h3>
        </z-card-header>
        <z-card-content class="flex flex-col gap-3">
          <p class="text-sm">
            Borra de este navegador tu perfil, tus viajes y los respaldos locales. No se puede
            deshacer: descarga antes un respaldo si quieres conservarlos. Los datos de la versión
            anterior no se tocan.
          </p>
          <div class="flex flex-wrap gap-2">
            <button
              z-button
              type="button"
              zType="outline"
              [disabled]="store.busy()"
              (click)="exportFullBackup()"
            >
              Descargar respaldo completo
            </button>
            <button
              z-button
              type="button"
              zType="destructive"
              [disabled]="store.busy()"
              (click)="confirmErase.set(true)"
            >
              Borrar todos los datos
            </button>
          </div>
        </z-card-content>
      </z-card>
    </section>

    <tr-legacy-export-dialog #legacyExport (confirmed)="store.exportLegacyData()" />
    <tr-confirm-dialog
      [(visible)]="confirmReplace"
      title="¿Reemplazar tus viajes?"
      description="Antes se guardará un respaldo local de todo lo que tienes ahora, para que puedas restaurarlo."
      confirmLabel="Reemplazar"
      (confirmed)="applyReplace()"
    />
    <tr-confirm-dialog
      [(visible)]="confirmRestore"
      title="¿Restaurar este respaldo?"
      description="Tus viajes volverán a ese momento. Antes se guarda un respaldo de lo que tienes ahora."
      confirmLabel="Restaurar"
      (confirmed)="restore()"
    />
    <tr-confirm-dialog
      [(visible)]="confirmErase"
      title="¿Borrar todos los datos?"
      description="Se borrarán tu perfil, tus viajes y los respaldos locales de este navegador. No se puede deshacer."
      confirmLabel="Borrar todo"
      (confirmed)="erase()"
    />
  `,
})
export class BackupPage {
  protected readonly store = inject(PortabilityStore);
  protected readonly includePersonalData = signal(false);
  protected readonly includeAttachments = signal(false);
  protected readonly strategy = signal<StrategyKind>('copy');
  protected readonly confirmReplace = signal(false);
  protected readonly confirmRestore = signal(false);
  protected readonly confirmErase = signal(false);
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
