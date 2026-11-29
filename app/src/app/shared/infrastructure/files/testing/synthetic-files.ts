/**
 * Archivos sintéticos para los tests de adjuntos: solo la cabecera real (*magic bytes*) y relleno.
 * No son imágenes decodificables; para eso está `syntheticImage` en los tests del compresor.
 */
const bytes = (head: readonly number[], size: number): Uint8Array<ArrayBuffer> => {
  const data = new Uint8Array(Math.max(size, head.length));
  data.set(head);
  return data;
};
const ascii = (text: string) => [...text].map((c) => c.charCodeAt(0));

export const SIGNATURES = {
  'image/jpeg': [0xff, 0xd8, 0xff, 0xe0],
  'image/png': [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
  'image/webp': [...ascii('RIFF'), 0x24, 0, 0, 0, ...ascii('WEBP')],
  'application/pdf': ascii('%PDF-1.7'),
} as const;

export type SyntheticType = keyof typeof SIGNATURES;

/** `Blob` con la firma de `type`, de `size` bytes y con el MIME `declared` (por defecto, el real). */
export function syntheticFile(type: SyntheticType, size = 64, declared: string = type): Blob {
  return new Blob([bytes(SIGNATURES[type], size)], { type: declared });
}

export const textFile = (text = 'no soy una imagen'): Blob =>
  new Blob([text], { type: 'image/jpeg' });

/** Lee todos los bytes de un `Blob` (para comparar lo guardado con lo leído). */
export async function blobBytes(blob: Blob): Promise<number[]> {
  const buffer =
    typeof blob.arrayBuffer === 'function'
      ? await blob.arrayBuffer()
      : await new Promise<ArrayBuffer>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result as ArrayBuffer);
          reader.onerror = () => reject(reader.error);
          reader.readAsArrayBuffer(blob);
        });
  return [...new Uint8Array(buffer)];
}
