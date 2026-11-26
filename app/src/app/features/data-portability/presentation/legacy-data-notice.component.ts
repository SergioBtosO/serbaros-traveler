import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { ZardButtonComponent } from '@/shared/components/button';
import { ConfirmDialogComponent } from '@/shared/ui/confirm-dialog.component';
import {
  DismissLegacyNotice,
  ExportLegacyData,
  GetLegacyDataStatusQuery,
} from '../application/legacy-data.use-cases';
import { LEGACY_NOTICE_PROVIDERS } from '../legacy-notice.providers';
import { LEGACY_DUMP_RECIPIENT } from '../domain/legacy-dump';
import { LegacyExportDialogComponent } from './legacy-export-dialog.component';
import { portabilityErrorMessage } from './portability-messages';

/**
 * Aviso al arrancar cuando el navegador tiene datos de la versión anterior (D-30). La migración es
 * manual: «Exportar mis datos» descarga la copia completa para enviarla a Serbaros, y «Empezar de
 * cero» cierra el aviso para siempre tras confirmar. Ninguna de las dos borra ni reescribe las claves
 * legacy. Se monta con `@defer` en la raíz de la app, también en la portada (ADR-023).
 */
@Component({
  selector: 'tr-legacy-data-notice',
  imports: [ZardButtonComponent, ConfirmDialogComponent, LegacyExportDialogComponent],
  providers: [...LEGACY_NOTICE_PROVIDERS],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (visible()) {
      <section
        role="region"
        aria-labelledby="legacy-notice-title"
        class="bg-card text-card-foreground border-border m-3 flex flex-col gap-3 rounded-lg border px-4 py-3 text-sm shadow-sm"
        data-testid="legacy-data-notice"
      >
        <h2 id="legacy-notice-title" class="font-heading text-base font-medium">
          Hemos encontrado datos de la versión anterior
        </h2>
        <p>
          Esta versión de Traveler no los carga sola. Si quieres que carguemos tus viajes en la
          nueva versión, exporta tus datos y envía el archivo a
          <strong>{{ recipient }}</strong>. Si prefieres, puedes empezar de cero: tus datos antiguos
          seguirán en este navegador.
        </p>
        @if (message(); as text) {
          <p role="status">{{ text }}</p>
        }
        <div class="flex flex-wrap gap-2">
          <button z-button type="button" [disabled]="busy()" (click)="exportDialog.open()">
            Exportar mis datos
          </button>
          <button
            z-button
            type="button"
            zType="outline"
            [disabled]="busy()"
            (click)="confirmFresh.set(true)"
          >
            Empezar de cero
          </button>
        </div>
      </section>
    }
    <tr-legacy-export-dialog #exportDialog (confirmed)="exportData()" />
    <tr-confirm-dialog
      [(visible)]="confirmFresh"
      title="¿Empezar de cero?"
      description="Esta versión empezará vacía y no volveremos a mostrarte este aviso. Tus datos antiguos no se borran: podrás exportarlos más tarde desde Respaldo y datos."
      confirmLabel="Empezar de cero"
      [destructive]="false"
      (confirmed)="startFresh()"
    />
  `,
})
export class LegacyDataNoticeComponent {
  private readonly status = inject(GetLegacyDataStatusQuery);
  private readonly exportLegacy = inject(ExportLegacyData);
  private readonly dismiss = inject(DismissLegacyNotice);

  protected readonly recipient = LEGACY_DUMP_RECIPIENT;
  protected readonly visible = signal(false);
  protected readonly busy = signal(false);
  protected readonly message = signal<string | null>(null);
  protected readonly confirmFresh = signal(false);

  constructor() {
    void this.status.execute().then(
      (s) => this.visible.set(s.showNotice),
      () => this.visible.set(false),
    );
  }

  protected async exportData(): Promise<void> {
    this.busy.set(true);
    const result = await this.exportLegacy.execute({ personalDataAcknowledged: true });
    this.busy.set(false);
    this.message.set(
      result.ok
        ? `Datos descargados (${result.value.fileName}). Envíalos a ${this.recipient}.`
        : portabilityErrorMessage(result.error),
    );
  }

  protected async startFresh(): Promise<void> {
    this.busy.set(true);
    const result = await this.dismiss.execute({ confirmed: true });
    this.busy.set(false);
    if (result.ok) this.visible.set(false);
    else this.message.set(portabilityErrorMessage(result.error));
  }
}
