import { FileExporter } from '../../application/file-exporter';

/** Adaptador de `FileExporter` para la web: `Blob` + `<a download>` (hexagonal §4). */
export class BrowserFileExporter extends FileExporter {
  async save(fileName: string, mimeType: string, content: string): Promise<void> {
    const url = URL.createObjectURL(new Blob([content], { type: mimeType }));
    try {
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      a.rel = 'noopener';
      a.click();
    } finally {
      // Se revoca en el siguiente turno: algunos navegadores cancelan la descarga si es inmediato.
      setTimeout(() => URL.revokeObjectURL(url), 0);
    }
  }
}
