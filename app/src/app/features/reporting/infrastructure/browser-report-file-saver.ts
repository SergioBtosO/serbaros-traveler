import { Injectable } from '@angular/core';
import { ReportFileSaver, type ReportFile } from '../application/report-ports';

/** Adaptador de `ReportFileSaver` para la web: `Blob` + `<a download>` (como el legacy). */
@Injectable()
export class BrowserReportFileSaver extends ReportFileSaver {
  save(file: ReportFile): Promise<void> {
    const blob =
      typeof file.content === 'string'
        ? new Blob([file.content], { type: file.mimeType })
        : file.content;
    const url = URL.createObjectURL(blob);
    try {
      const a = document.createElement('a');
      a.href = url;
      a.download = file.name;
      a.rel = 'noopener';
      a.click();
    } finally {
      // Se revoca en el siguiente turno: algunos navegadores cancelan la descarga si es inmediato.
      setTimeout(() => URL.revokeObjectURL(url), 0);
    }
    return Promise.resolve();
  }
}
