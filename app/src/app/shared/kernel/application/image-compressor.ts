/**
 * Perfiles de compresión del legacy (ADR-017): portada 1280×800 a JPEG 0,8 (l. 8190) y foto de
 * experiencia a 960 px en el lado largo y JPEG 0,72 (RN-50, l. 13056-13081).
 */
export const IMAGE_PROFILES = {
  cover: { maxWidth: 1280, maxHeight: 800, quality: 0.8 },
  photo: { maxWidth: 960, maxHeight: 960, quality: 0.72 },
} as const;
export type ImageProfile = keyof typeof IMAGE_PROFILES;

/**
 * Puerto de salida: redimensiona y recomprime una imagen a JPEG según su perfil. Se llama **antes**
 * de abrir la transacción (canvas no puede esperar dentro de IndexedDB, hexagonal §7).
 * Contrato fijado en el arranque de S05; el adaptador real (`CanvasImageCompressor`) llega con TV1-034.
 */
export abstract class ImageCompressor {
  abstract compress(image: Blob, profile: ImageProfile): Promise<Blob>;
}
