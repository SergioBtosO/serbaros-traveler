import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ZardButtonComponent } from '@/shared/components/button';
import { ZardCardImports } from '@/shared/components/card';
import { ConfirmDialogComponent } from '@/shared/ui/confirm-dialog.component';
import type { BackupReason } from '../application/backup-store';
import type { ImportWarningCode } from '../domain/import-plan';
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
 * Respaldo y datos (TV1-022–024): exportar (sin PII ni adjuntos por defecto, D-07/D-27), importar
 * con vista previa y estrategia (ADR-014), migrar los datos de la versión anterior (ADR-005) y
 * restaurar los respaldos locales. Toda acción que reemplaza datos pide confirmación (D-21).
 */
@Component({
  selector: 'tr-backup-page',
  imports: [DatePipe, DecimalPipe, ZardButtonComponent, ConfirmDialogComponent, ...ZardCardImports],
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

      @if (store.migration(); as migration) {
        @if (migration.status === 'pending') {
          <z-card data-testid="migration-card">
            <z-card-header>
              <h3 data-slot="card-title" class="font-heading text-base/snug font-medium">
                Datos de la versión anterior
              </h3>
            </z-card-header>
            <z-card-content class="flex flex-col gap-3">
              <p class="text-sm">
                Hemos encontrado {{ migration.plan.candidates.length }}
                {{ migration.plan.candidates.length === 1 ? 'viaje' : 'viajes' }} de la versión
                anterior en este navegador. Se copian a esta versión; los datos antiguos no se
                borran y antes se guarda un respaldo local.
              </p>
              <ul class="text-muted-foreground list-disc pl-5 text-sm">
                @for (c of migration.plan.candidates; track c.sourceId) {
                  <li>
                    {{ c.title }}
                    @if (c.conflict) {
                      (ya migrado)
                    }
                  </li>
                }
              </ul>
              <button
                z-button
                type="button"
                class="self-start"
                [disabled]="store.busy()"
                (click)="store.migrate()"
              >
                Migrar mis datos
              </button>
            </z-card-content>
          </z-card>
        }
      }
      @if (store.migration(); as migration) {
        @if (migration.status === 'blocked') {
          <z-card data-testid="migration-blocked">
            <z-card-header>
              <h3 data-slot="card-title" class="font-heading text-base/snug font-medium">
                Datos de la versión anterior dañados
              </h3>
            </z-card-header>
            <z-card-content class="flex flex-col gap-3">
              <p class="text-sm" role="alert">
                Los viajes guardados por la versión anterior en este navegador están dañados y no se
                pueden leer. No se ha migrado nada y no se ha borrado nada.
              </p>
              @if (migration.olderAvailable) {
                <p class="text-muted-foreground text-sm">
                  Hay además un mapa guardado más antiguo (v3/v2). Puedes migrarlo en su lugar, pero
                  quizá no tenga tus últimos cambios.
                </p>
                <button
                  z-button
                  type="button"
                  zType="outline"
                  class="self-start"
                  [disabled]="store.busy()"
                  (click)="confirmOlder.set(true)"
                >
                  Migrar el mapa antiguo
                </button>
              }
            </z-card-content>
          </z-card>
        }
      }
      @if (store.lastMigration(); as done) {
        <p class="text-sm" role="status">
          Migración completada: {{ done.migratedTrips }}
          {{ done.migratedTrips === 1 ? 'viaje' : 'viajes' }}.
        </p>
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
          }
        </z-card-content>
      </z-card>

      <z-card>
        <z-card-header>
          <h3 data-slot="card-title" class="font-heading text-base/snug font-medium">
            Respaldos en este dispositivo
          </h3>
        </z-card-header>
        <z-card-content>
          @if (store.backups().length === 0) {
            <p class="text-muted-foreground text-sm">Aún no hay respaldos locales.</p>
          } @else {
            <ul class="flex flex-col gap-2" aria-label="Respaldos locales">
              @for (b of store.backups(); track b.id) {
                <li class="flex items-center justify-between gap-2 text-sm">
                  <span>
                    {{ reasonText[b.reason] }} · {{ b.createdAt | date: 'medium' }} ·
                    {{ b.label }}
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
            <p class="mt-2 text-sm" role="status">
              Respaldo restaurado: {{ restored.restoredTrips }}
              {{ restored.restoredTrips === 1 ? 'viaje' : 'viajes' }}.
            </p>
          }
        </z-card-content>
      </z-card>
    </section>

    <tr-confirm-dialog
      [(visible)]="confirmReplace"
      title="¿Reemplazar tus viajes?"
      description="Antes se guardará un respaldo local de todo lo que tienes ahora, para que puedas restaurarlo."
      confirmLabel="Reemplazar"
      (confirmed)="applyReplace()"
    />
    <tr-confirm-dialog
      [(visible)]="confirmOlder"
      title="¿Migrar el mapa antiguo?"
      description="Los datos más recientes (v4) están dañados. Se migrará el mapa guardado más antiguo; antes se guarda un respaldo con el valor exacto de todas las claves."
      confirmLabel="Migrar mapa antiguo"
      [destructive]="false"
      (confirmed)="store.migrate({ useOlderFormats: true })"
    />
    <tr-confirm-dialog
      [(visible)]="confirmRestore"
      title="¿Restaurar este respaldo?"
      description="Tus viajes volverán a ese momento. Antes se guarda un respaldo de lo que tienes ahora."
      confirmLabel="Restaurar"
      (confirmed)="restore()"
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
  protected readonly confirmOlder = signal(false);
  private readonly restoreId = signal<string | null>(null);
  protected readonly formatText = FORMAT_TEXT;
  protected readonly warningText = WARNING_TEXT;
  protected readonly reasonText = REASON_TEXT;
  protected readonly warnings = computed<ImportWarningCode[]>(() => [
    ...new Set((this.store.plan()?.warnings ?? []).map((w) => w.code)),
  ]);

  constructor() {
    void this.store.load();
  }

  protected exportBackup(): Promise<void> {
    return this.store.export({
      includePersonalData: this.includePersonalData(),
      includeAttachments: this.includeAttachments(),
    });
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
}
