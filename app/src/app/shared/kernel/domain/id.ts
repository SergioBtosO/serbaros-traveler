/** Identificador UUID con marca de tipo (ADR-019). Evita mezclar IDs de agregados distintos. */
export type Id<Brand extends string> = string & { readonly __brand: Brand };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export const isUuid = (value: string): boolean => UUID.test(value);

/** Valida un UUID y le pone la marca pedida. `null` si no lo es (por ejemplo, un id legacy `trip_…`). */
export function parseId<Brand extends string>(value: string): Id<Brand> | null {
  return isUuid(value) ? (value.toLowerCase() as Id<Brand>) : null;
}
