/**
 * Conversión Blob ↔ data URL para las fotos incrustadas del respaldo (D-46). Solo infraestructura:
 * usa `atob`/`btoa` y `Blob`. La validación (MIME por magic bytes y topes D-27) la hace
 * `inspectDataUrl` en el dominio antes de decodificar.
 */
async function bytesOf(blob: Blob): Promise<Uint8Array> {
  if (typeof blob.arrayBuffer === 'function') return new Uint8Array(await blob.arrayBuffer());
  return new Uint8Array(
    await new Promise<ArrayBuffer>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as ArrayBuffer);
      reader.onerror = () => reject(reader.error);
      reader.readAsArrayBuffer(blob);
    }),
  );
}

export async function blobToDataUrl(blob: Blob, mimeType: string): Promise<string> {
  const bytes = await bytesOf(blob);
  let binary = '';
  const CHUNK = 0x8000;
  for (let i = 0; i < bytes.length; i += CHUNK) {
    binary += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  }
  return `data:${mimeType};base64,${btoa(binary)}`;
}

/** Data URL **ya validada** → Blob con su MIME. */
export function dataUrlToBlob(dataUrl: string, mimeType: string): Blob {
  const payload = dataUrl.slice(dataUrl.indexOf(',') + 1);
  const binary = atob(payload);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type: mimeType });
}
