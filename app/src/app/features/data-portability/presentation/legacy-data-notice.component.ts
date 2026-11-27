import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { ZardButtonComponent } from '@/shared/components/button';
import { ConfirmDialogComponent } from '@/shared/ui/confirm-dialog.component';
import {
  DismissLegacyNotice,
  EraseLegacyStorage,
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
  templateUrl: './legacy-data-notice.component.html',
})
export class LegacyDataNoticeComponent {
  private readonly status = inject(GetLegacyDataStatusQuery);
  private readonly exportLegacy = inject(ExportLegacyData);
  private readonly dismiss = inject(DismissLegacyNotice);
  private readonly eraseLegacyStorage = inject(EraseLegacyStorage);

  protected readonly recipient = LEGACY_DUMP_RECIPIENT;
  protected readonly visible = signal(false);
  protected readonly hasErasableData = signal(false);
  protected readonly exportedDump = signal(false);
  protected readonly busy = signal(false);
  protected readonly message = signal<string | null>(null);
  protected readonly confirmFresh = signal(false);
  protected readonly confirmErase = signal(false);

  constructor() {
    void this.status.execute().then(
      (s) => {
        this.visible.set(s.showNotice);
        this.hasErasableData.set(s.hasErasableData);
        this.exportedDump.set(s.hasExportedDump);
      },
      () => this.visible.set(false),
    );
  }

  protected async exportData(): Promise<void> {
    this.busy.set(true);
    const result = await this.exportLegacy.execute({ personalDataAcknowledged: true });
    this.busy.set(false);
    if (result.ok) this.exportedDump.set(true);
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

  protected async eraseLegacy(): Promise<void> {
    this.busy.set(true);
    const result = await this.eraseLegacyStorage.execute({ confirmed: true });
    this.busy.set(false);
    if (result.ok) {
      this.hasErasableData.set(false);
      this.visible.set(false);
    } else {
      this.message.set(portabilityErrorMessage(result.error));
    }
  }
}
