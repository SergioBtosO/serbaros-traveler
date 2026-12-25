import { UploadedTrips, type UploadState } from '../application/uploaded-trips';

export class MemoryUploadedTrips extends UploadedTrips {
  readonly known = new Map<string, UploadState>();
  private readonly listeners = new Set<() => void>();

  constructor(uploaded: readonly string[] = []) {
    super();
    for (const id of uploaded) this.known.set(id, 'uploaded');
  }

  load = async () => undefined;
  state = (tripId: string) => this.known.get(tripId) ?? null;
  async note(tripId: string, state: UploadState): Promise<void> {
    if (state === 'sending' && this.isReadOnly(tripId)) return;
    this.known.set(tripId, state);
    for (const listener of this.listeners) listener();
  }
  async notSent(tripId: string): Promise<void> {
    if (this.known.get(tripId) === 'sending') this.known.delete(tripId);
  }
  onChange(listener: () => void): void {
    this.listeners.add(listener);
  }
}
