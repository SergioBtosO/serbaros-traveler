/**
 * Lo último que esta sesión ha leído de cada agregado. De aquí sale la versión de `If-Match`: es la que
 * tenía la app delante, no una releída al guardar, que ocultaría el cambio de otra persona (`D-82`).
 * Una versión nunca retrocede, así que una respuesta atrasada no pisa a otra más nueva.
 */
export class LastSeen<T> {
  private readonly entries = new Map<string, { version: number | null; value: T }>();

  note(id: string, version: number | null, value: T): T {
    const known = this.entries.get(id);
    if (known && (version ?? 0) < (known.version ?? 0)) return known.value;
    this.entries.set(id, { version, value });
    return value;
  }

  get(id: string): { readonly version: number | null; readonly value: T } | null {
    return this.entries.get(id) ?? null;
  }

  /** Lo ya leído o, si nadie lo ha leído todavía, lo que traiga `load` (que lo anota). */
  async require(
    id: string,
    load: () => Promise<unknown>,
  ): Promise<{ readonly version: number | null; readonly value: T }> {
    const known = this.entries.get(id);
    if (known) return known;
    await load();
    const loaded = this.entries.get(id);
    // Quien carga lanza si no existe; llegar aquí sería un fallo de programación.
    if (!loaded) throw new Error('El adaptador no anotó lo que leyó');
    return loaded;
  }

  forget(id: string): void {
    this.entries.delete(id);
  }
}
