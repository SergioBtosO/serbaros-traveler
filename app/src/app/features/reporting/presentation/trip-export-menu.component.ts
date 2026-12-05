import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideChevronDown,
  lucideDownload,
  lucideEllipsisVertical,
  lucideFileCode,
  lucideFileText,
  lucideImage,
  lucidePencil,
  lucidePrinter,
} from '@ng-icons/lucide';
import { ZardButtonComponent } from '@/shared/components/button';
import { ZardDropdownImports } from '@/shared/components/dropdown';
import type { TripId } from '@/shared/kernel/domain/ids';
import { ExportTripReport, type ExportOutcome } from '../application/export-trip-report.use-case';
import type { ReportFormat } from '../application/trip-report-model';

const MESSAGES: Readonly<Record<ExportOutcome['kind'], string>> = {
  saved: 'descargado',
  missing: 'Este viaje ya no existe.',
  failed: 'No se pudo generar el archivo. Inténtalo de nuevo.',
};

/**
 * Menú «Exportar» del espacio del viaje (TV1-037, legacy `#doc-export-dropdown`, `workspace-only`):
 * Word (.doc HTML), PDF (página de impresión, D-49), HTML y PNG del mapa. El resultado se anuncia en
 * una región `status`.
 */
@Component({
  selector: 'tr-trip-export-menu',
  imports: [RouterLink, NgIcon, ZardButtonComponent, ...ZardDropdownImports],
  viewProviders: [
    provideIcons({
      lucideChevronDown,
      lucideDownload,
      lucideEllipsisVertical,
      lucideFileCode,
      lucideFileText,
      lucideImage,
      lucidePencil,
      lucidePrinter,
    }),
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './trip-export-menu.component.html',
})
export class TripExportMenuComponent {
  readonly tripId = input.required<string>();
  /** Estilo del botón sobre la portada (fondo claro sobre la imagen). */
  readonly onCover = input(false);
  /** Modo compacto `[ ⋮ ]` para cabecera móvil con acceso opcional a Editar viaje. */
  readonly compact = input(false);
  readonly editLink = input<readonly unknown[] | null>(null);
  private readonly exporter = inject(ExportTripReport);
  protected readonly busy = signal(false);
  protected readonly status = signal('');

  protected exportDocument(format: ReportFormat): void {
    void this.run(() => this.exporter.document(this.tripId() as TripId, format));
  }

  protected exportMap(): void {
    void this.run(() => this.exporter.mapImage(this.tripId() as TripId));
  }

  private async run(action: () => Promise<ExportOutcome>): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    this.status.set('Generando el archivo…');
    try {
      const outcome = await action();
      this.status.set(
        outcome.kind === 'saved'
          ? `${outcome.fileName} ${MESSAGES.saved}.`
          : MESSAGES[outcome.kind],
      );
    } catch {
      this.status.set(MESSAGES.failed);
    } finally {
      this.busy.set(false);
    }
  }
}
