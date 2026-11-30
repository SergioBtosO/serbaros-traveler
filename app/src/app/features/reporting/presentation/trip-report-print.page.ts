import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
  ViewEncapsulation,
} from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideArrowLeft, lucidePrinter } from '@ng-icons/lucide';
import { ZardButtonComponent } from '@/shared/components/button';
import { ZardEmptyComponent } from '@/shared/components/empty';
import { BlobImageComponent } from '@/shared/ui/lightbox/blob-image.component';
import type { TripId } from '@/shared/kernel/domain/ids';
import { GetTripReportQuery } from '../application/get-trip-report.query';
import {
  amount,
  countriesPercent,
  documentTitle,
  itineraryFooterLabel,
  longDate,
  reportKpis,
  STATUS_TEXT,
  subtitle,
  tariffsNote,
  transportText,
} from '../application/report-text';
import type { TripReportModel } from '../application/trip-report-model';

type PrintState =
  | { readonly kind: 'loading' }
  | { readonly kind: 'missing' }
  | { readonly kind: 'error' }
  | { readonly kind: 'ready'; readonly model: TripReportModel };

const HEX_COLOR = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;

/**
 * Página de impresión del informe (`imprimir/viajes/:tripId`, D-49, INF-2): el PDF sale de imprimir
 * esta página con el CSS de impresión (A4, márgenes de 14 mm, cabecera de tabla en cada hoja y sin
 * cortar filas ni el mapa), sin `window.open` + `document.write` (ADR-016). Todo se pinta con
 * plantillas de Angular; la portada y el mapa son `Blob` con URL `blob:` propia. Al imprimir solo se
 * ve el informe: el resto del shell se oculta.
 */
@Component({
  selector: 'tr-trip-report-print-page',
  imports: [RouterLink, NgIcon, ZardButtonComponent, ZardEmptyComponent, BlobImageComponent],
  viewProviders: [provideIcons({ lucideArrowLeft, lucidePrinter })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  // Sin encapsulación: las reglas `@media print` tienen que alcanzar al shell para ocultarlo.
  encapsulation: ViewEncapsulation.None,
  templateUrl: './trip-report-print.page.html',
  styleUrl: './trip-report-print.page.css',
})
export class TripReportPrintPage {
  /** Vinculado desde el parámetro `:tripId` (withComponentInputBinding). */
  readonly tripId = input.required<string>();
  private readonly query = inject(GetTripReportQuery);
  private readonly title = inject(Title);
  protected readonly state = signal<PrintState>({ kind: 'loading' });
  protected readonly model = computed(() => {
    const s = this.state();
    return s.kind === 'ready' ? s.model : null;
  });
  protected readonly kpis = computed(() => {
    const m = this.model();
    return m ? reportKpis(m) : [];
  });

  protected readonly amount = amount;
  protected readonly longDate = longDate;
  protected readonly subtitle = subtitle;
  protected readonly transportText = transportText;
  protected readonly itineraryFooterLabel = itineraryFooterLabel;
  protected readonly tariffsNote = tariffsNote;
  protected readonly countriesPercent = countriesPercent;
  protected readonly statusText = STATUS_TEXT;
  protected readonly safeColor = (color: string) => (HEX_COLOR.test(color) ? color : '#94a3b8');

  constructor() {
    effect(() => void this.load(this.tripId()));
  }

  protected print(): void {
    window.print();
  }

  private async load(id: string): Promise<void> {
    this.state.set({ kind: 'loading' });
    try {
      const model = await this.query.execute(id as TripId);
      if (id !== this.tripId()) return;
      if (!model) {
        this.state.set({ kind: 'missing' });
        return;
      }
      this.title.setTitle(documentTitle(model));
      this.state.set({ kind: 'ready', model });
    } catch {
      if (id === this.tripId()) this.state.set({ kind: 'error' });
    }
  }
}
