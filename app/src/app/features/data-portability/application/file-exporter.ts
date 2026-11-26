/** Puerto de salida: entrega un archivo al usuario (descarga en web, Share en V3). */
export abstract class FileExporter {
  abstract save(fileName: string, mimeType: string, content: string): Promise<void>;
}
