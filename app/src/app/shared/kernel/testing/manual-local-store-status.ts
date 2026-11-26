import { LocalStoreStatus, type LocalStoreEvent } from '../application/local-store-status';

/** Doble de LocalStoreStatus: no avisa de nada hasta que el test llama a `emit`. */
export class ManualLocalStoreStatus extends LocalStoreStatus {
  readonly listeners = new Set<(event: LocalStoreEvent) => void>();

  subscribe(listener: (event: LocalStoreEvent) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  emit(event: LocalStoreEvent): void {
    for (const listener of this.listeners) listener(event);
  }
}
