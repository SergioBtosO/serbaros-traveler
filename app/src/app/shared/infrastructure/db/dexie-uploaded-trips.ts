import type { Clock } from '@/shared/kernel/application/clock';
import { UploadedTrips, type UploadState } from '@/shared/kernel/application/uploaded-trips';
import type { DataPortabilityDbTables } from './data-portability-tables';

const PREFIX = 'tripUpload:';

/**
 * Marcas en la tabla `meta`. No van en el viaje, que se conserva como estaba, ni se borran con él: si
 * vuelve desde un respaldo, sigue siendo el que se subió. «Borrar todos los datos» sí las borra.
 */
export class DexieUploadedTrips extends UploadedTrips {
  private known = new Map<string, UploadState>();
  private readonly listeners = new Set<() => void>();

  constructor(
    private readonly tables: Pick<DataPortabilityDbTables, 'meta'>,
    private readonly clock: Clock,
  ) {
    super();
  }

  async load(): Promise<void> {
    const records = await this.tables.meta.where('key').startsWith(PREFIX).toArray();
    this.known = new Map(
      records.map(({ key, value }) => [
        key.slice(PREFIX.length),
        value === 'uploaded' ? 'uploaded' : 'sending',
      ]),
    );
    this.changed();
  }

  state(tripId: string): UploadState | null {
    return this.known.get(tripId) ?? null;
  }

  async note(tripId: string, state: UploadState): Promise<void> {
    if (state === 'sending' && this.isReadOnly(tripId)) return;
    await this.tables.meta.put({
      key: PREFIX + tripId,
      value: state,
      updatedAt: this.clock.now(),
    });
    this.known.set(tripId, state);
    this.changed();
  }

  async notSent(tripId: string): Promise<void> {
    if (this.state(tripId) !== 'sending') return;
    await this.tables.meta.delete(PREFIX + tripId);
    this.known.delete(tripId);
    this.changed();
  }

  onChange(listener: () => void): void {
    this.listeners.add(listener);
  }

  private changed(): void {
    for (const listener of this.listeners) listener();
  }
}
