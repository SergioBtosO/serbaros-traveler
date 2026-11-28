/**
 * fake-indexeddb clona con el `structuredClone` de Node, que no reconoce el `Blob` de jsdom y lo
 * convierte en `{}`. En un navegador real IndexedDB guarda Blobs sin problema. Para los tests se usa un
 * clon que conserva los `Blob` (son inmutables, compartirlos no cambia nada) y clona el resto.
 */
function cloneKeepingBlobs<T>(value: T, native: typeof structuredClone): T {
  if (value instanceof Blob) return value;
  if (Array.isArray(value)) return value.map((item) => cloneKeepingBlobs(item, native)) as T;
  if (value && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype) {
    const copy: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value)) copy[key] = cloneKeepingBlobs(item, native);
    return copy as T;
  }
  return native(value);
}

/** Llamar en el `describe` de los specs que guardan Blobs en fake-indexeddb. */
export function useBlobSafeStructuredClone(): void {
  const native = globalThis.structuredClone;
  beforeEach(() => {
    vi.stubGlobal('structuredClone', <T>(value: T) => cloneKeepingBlobs(value, native));
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });
}
