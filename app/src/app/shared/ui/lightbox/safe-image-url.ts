/**
 * ¿Se puede pintar esta URL en un `<img>`? (ADR-016). Las imágenes de usuario se sirven siempre como
 * `blob:` desde `FileStorage`, así que solo se admiten URLs `blob:` creadas en este origen y recursos
 * del propio origen (`/assets/…`). Nunca `data:` importadas, `javascript:` ni hosts ajenos.
 */
export function isSafeImageUrl(
  url: string,
  origin: string = globalThis.location?.origin ?? '',
): boolean {
  if (typeof url !== 'string' || url.trim() === '' || !origin || origin === 'null') return false;
  if (url.startsWith('blob:')) {
    // Una URL blob: lleva el origen que la creó: `blob:https://traveler.serbaros.com/<uuid>`.
    try {
      return new URL(url.slice('blob:'.length)).origin === origin;
    } catch {
      return false;
    }
  }
  try {
    const parsed = new URL(url, origin);
    return (
      (parsed.protocol === 'https:' || parsed.protocol === 'http:') && parsed.origin === origin
    );
  } catch {
    return false;
  }
}
