import { Injectable, inject } from '@angular/core';
import {
  LocalStoreStatus,
  type LocalStoreEvent,
} from '@/shared/kernel/application/local-store-status';
import { TravelerDb } from './traveler-db';

/**
 * Adaptador de LocalStoreStatus sobre los eventos de TravelerDb (O4). TravelerDb ya cierra su conexión
 * al recibir `versionchange`; aquí solo se reenvía el aviso a quien lo muestre (el shell).
 * Recuerda el último evento: quien se suscribe tarde también se entera.
 */
@Injectable()
export class DexieLocalStoreStatus extends LocalStoreStatus {
  private readonly listeners = new Set<(event: LocalStoreEvent) => void>();
  private last: LocalStoreEvent | null = null;

  constructor() {
    super();
    inject(TravelerDb).onLifecycle((event) => {
      this.last = event;
      for (const listener of this.listeners) listener(event);
    });
  }

  subscribe(listener: (event: LocalStoreEvent) => void): () => void {
    this.listeners.add(listener);
    if (this.last) listener(this.last);
    return () => this.listeners.delete(listener);
  }
}
