import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideDownload } from '@ng-icons/lucide';
import { ZardButtonComponent } from '@/shared/components/button';
import { ZardDialogImports } from '@/shared/components/dialog/dialog.imports';

export interface ReceiptPreview {
  readonly name: string;
  readonly url: string;
  readonly isImage: boolean;
  readonly description?: string;
}

/** Diálogo compartido para previsualizar y descargar un comprobante adjunto (imagen o PDF). */
@Component({
  selector: 'tr-receipt-preview-dialog',
  imports: [...ZardDialogImports, NgIcon, ZardButtonComponent],
  viewProviders: [provideIcons({ lucideDownload })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './receipt-preview-dialog.component.html',
})
export class ReceiptPreviewDialogComponent {
  private readonly document = inject(DOCUMENT);

  readonly preview = input<ReceiptPreview | null>(null);
  readonly closed = output<void>();

  protected download(): void {
    const current = this.preview();
    if (!current) return;
    const a = this.document.createElement('a');
    a.href = current.url;
    a.download = current.name;
    a.rel = 'noopener';
    a.click();
  }
}
